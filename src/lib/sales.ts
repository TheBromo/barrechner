import "server-only";
import { query } from "@/lib/db";
import { SALES_PER_REQUEST, type OutgoingSale } from "@/lib/sales-outbox";
import type { BarConfig } from "@/lib/types";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_LINES = 200;
const MAX_QUANTITY = 1000;
/** Older sales come from a device with a broken clock or are made up. */
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

/** A party goes on after midnight, so a day lasts from 6 in the morning until 6 the next morning. */
const DAY = "(sold_at at time zone 'Europe/Zurich' - interval '6 hours')::date";

type StoredLine = { drink: string; size: string; price: number; qty: number };

function isSale(value: unknown): value is OutgoingSale {
  const sale = value as OutgoingSale | null;
  return typeof sale === "object" && sale !== null
    && typeof sale.id === "string" && UUID.test(sale.id)
    && Number.isInteger(sale.revision) && sale.revision > 0 && sale.revision < 2 ** 31
    && typeof sale.byCard === "boolean" && (sale.byTwint === undefined || typeof sale.byTwint === "boolean") && !(sale.byCard && sale.byTwint)
    && typeof sale.voided === "boolean" && Number.isFinite(sale.soldAt)
    && Array.isArray(sale.lines) && sale.lines.length > 0 && sale.lines.length <= MAX_LINES
    && sale.lines.every((line) => typeof line?.key === "string" && Number.isInteger(line.qty) && line.qty > 0 && line.qty <= MAX_QUANTITY);
}

/** Maps the key of an order line to what the menu said about that drink. */
function priceList(config: BarConfig) {
  return new Map<string, Omit<StoredLine, "qty">>(config.categories.flatMap((category) => category.drinks).flatMap((drink) =>
    drink.variants.map((variant) => [`${drink.id}:${variant.id}`, { drink: drink.name, size: variant.label, price: variant.price }] as const)));
}

/** Finds a bar by its address, or by an earlier address that still redirects. */
async function findBarId(slug: string): Promise<string | null> {
  const [bar] = await query<{ id: string }>(
    `select id from bars where slug = $1
     union all select bar_id from slug_redirects where old_slug = $1 and expires_at > now() limit 1`,
    [slug],
  );
  return bar?.id ?? null;
}

/**
 * Stores completed orders that a calculator sent.
 *
 * Calculators need no account, so nothing in the request is trusted: names and prices come from the
 * published menu, and orders that do not fit it are left out. An order may arrive several times and
 * in any order, for example after a lost connection. It counts once, and not at all once it is voided.
 */
export async function storeSales(slug: string, request: unknown): Promise<void> {
  const { sentAt, sales } = (request ?? {}) as { sentAt?: unknown; sales?: unknown };
  if (typeof sentAt !== "number" || !Number.isFinite(sentAt) || !Array.isArray(sales)) return;
  const valid = sales.slice(0, SALES_PER_REQUEST).filter(isSale);
  const barId = valid.length ? await findBarId(slug) : null;
  if (!barId) return;
  const revisions = await query<{ version: number; config: BarConfig }>(
    "select version, config from bar_revisions where bar_id = $1 and version = any($2::int[])",
    [barId, [...new Set(valid.map((sale) => sale.revision))]],
  );
  const prices = new Map(revisions.map((revision) => [revision.version, priceList(revision.config)]));
  const now = Date.now();
  for (const sale of valid) {
    const lines = sale.lines.map(({ key, qty }): StoredLine | null => {
      const item = prices.get(sale.revision)?.get(key);
      return item ? { ...item, qty } : null;
    });
    // Compared with the time of sending, so the clock of the device does not have to be right.
    const age = Math.max(0, sentAt - sale.soldAt);
    if (lines.includes(null) || age > MAX_AGE_MS) continue;
    await query(
      `insert into sales(id, bar_id, by_card, by_twint, lines, voided, sold_at) values($1, $2, $3, $4, $5, $6, $7)
       on conflict (id) do update set voided = sales.voided or excluded.voided where sales.bar_id = excluded.bar_id`,
      [sale.id, barId, sale.byCard, sale.byTwint ?? false, JSON.stringify(lines), sale.voided, new Date(now - age)],
    );
  }
}

/** Amounts are in Rappen. */
export type SalesReport = {
  /** All days with sales as `YYYY-MM-DD`, newest first. */
  days: string[];
  /** The day that the figures are about, or `null` for all days together. */
  day: string | null;
  orders: number;
  quantity: number;
  cash: number;
  card: number;
  twint: number;
  /** Most sold first. */
  drinks: { drink: string; size: string; quantity: number; cardQuantity: number; twintQuantity: number; amount: number }[];
  /** From the first to the last hour with sales. Empty if the report is about all days. */
  hours: { hour: number; orders: number; amount: number }[];
};

/**
 * Sums up what a bar sold.
 *
 * Check that the user owns the bar before calling this.
 *
 * @param requested - A day as `YYYY-MM-DD` or `alle`. The latest day is used if there were no sales on that day.
 */
export async function salesReport(barId: string, requested?: string): Promise<SalesReport> {
  const days = (await query<{ day: string }>(
    `select distinct to_char(${DAY}, 'YYYY-MM-DD') as day from sales where bar_id = $1 and not voided order by day desc`,
    [barId],
  )).map((row) => row.day);
  const day = requested === "alle" ? null : days.find((item) => item === requested) ?? days[0] ?? null;
  const filter = `bar_id = $1 and not voided and ($2::date is null or ${DAY} = $2::date)`;
  const [drinks, orders] = await Promise.all([
    query<SalesReport["drinks"][number] & { cardAmount: number; twintAmount: number }>(
      `select line->>'drink' as drink, line->>'size' as size, sum((line->>'qty')::int)::int as quantity,
         coalesce(sum((line->>'qty')::int) filter (where by_card), 0)::int as "cardQuantity",
         coalesce(sum((line->>'qty')::int) filter (where by_twint), 0)::int as "twintQuantity",
         sum((line->>'qty')::int * (line->>'price')::bigint)::float8 as amount,
         coalesce(sum((line->>'qty')::int * (line->>'price')::bigint) filter (where by_card), 0)::float8 as "cardAmount",
         coalesce(sum((line->>'qty')::int * (line->>'price')::bigint) filter (where by_twint), 0)::float8 as "twintAmount"
       from sales cross join jsonb_array_elements(lines) as line
       where ${filter} group by 1, 2 order by quantity desc, amount desc, drink, size`,
      [barId, day],
    ),
    query<{ position: number; orders: number; amount: number }>(
      `select extract(hour from sold_at at time zone 'Europe/Zurich' - interval '6 hours')::int as position, count(*)::int as orders,
         sum((select sum((line->>'qty')::int * (line->>'price')::bigint) from jsonb_array_elements(lines) as line))::float8 as amount
       from sales where ${filter} group by 1 order by 1`,
      [barId, day],
    ),
  ]);
  const amount = drinks.reduce((sum, item) => sum + item.amount, 0);
  const card = drinks.reduce((sum, item) => sum + item.cardAmount, 0);
  const twint = drinks.reduce((sum, item) => sum + item.twintAmount, 0);
  const hours: SalesReport["hours"] = [];
  if (day && orders.length) {
    for (let position = orders[0].position; position <= orders[orders.length - 1].position; position += 1) {
      const found = orders.find((row) => row.position === position);
      hours.push({ hour: (position + 6) % 24, orders: found?.orders ?? 0, amount: found?.amount ?? 0 });
    }
  }
  return {
    days, day, hours, card, twint, cash: amount - card - twint,
    orders: orders.reduce((sum, row) => sum + row.orders, 0),
    quantity: drinks.reduce((sum, item) => sum + item.quantity, 0),
    drinks: drinks.map(({ drink, size, quantity, cardQuantity, twintQuantity, amount: total }) => ({ drink, size, quantity, cardQuantity, twintQuantity, amount: total })),
  };
}

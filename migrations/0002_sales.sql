-- One row per completed order. The ID comes from the device, so an order that is sent twice counts once.
create table sales (
  id uuid primary key,
  bar_id uuid not null references bars(id) on delete cascade,
  by_card boolean not null,
  -- [{ "drink": text, "size": text, "price": Rappen, "qty": integer }], as it was sold
  lines jsonb not null,
  -- The team brought the order back, so it does not count. The row stays, in case the order arrives again.
  voided boolean not null default false,
  sold_at timestamptz not null
);

create index sales_bar_sold_at_idx on sales(bar_id, sold_at);

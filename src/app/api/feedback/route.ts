import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { assertEmailConfigured, sendFeedbackEmail } from "@/lib/email";
import { userMessage } from "@/lib/errors";
import { validateFeedback } from "@/lib/feedback";
import { resolveHost } from "@/lib/hostname";
import { logError } from "@/lib/log";
import { enforceRateLimit } from "@/lib/rate-limit";

/**
 * `POST /api/feedback` with `{ message }` sends feedback to the operator by email.
 *
 * On the address of a bar, anyone can send it. On the platform, only signed-in owners can. This is not
 * a Server Action, because a calculator can stay open for days and must still work after a deployment.
 * A failure returns an `error` message in German.
 */
export async function POST(request: NextRequest) {
  try {
    const host = resolveHost(request.headers.get("host") ?? "");
    const user = host.kind === "platform" ? await currentUser() : null;
    if (host.kind === "platform" && !user) return NextResponse.json({ error: "Bitte melde dich an." }, { status: 401 });
    const body = await request.json().catch(() => null) as { message?: unknown } | null;
    const message = validateFeedback(body?.message);
    // The whole team of a bar often shares one IP address.
    await enforceRateLimit("feedback", 10, 60 * 60);
    assertEmailConfigured();
    await sendFeedbackEmail(message, host.kind === "tenant" ? { slug: host.slug } : { ownerEmail: user!.email });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logError("feedback.send", error);
    return NextResponse.json({ error: userMessage(error, "Das Feedback konnte nicht gesendet werden. Bitte versuche es später erneut.") }, { status: 400 });
  }
}

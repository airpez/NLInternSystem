import { processIntake, IntakeError, type FormbricksPayload } from "@/server/intake";
import { verifyFormbricksWebhook } from "@/lib/webhook";

export async function POST(request: Request) {
  const secret = process.env.FORMBRICKS_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ error: "FORMBRICKS_WEBHOOK_SECRET is not configured" }, { status: 500 });
  }
  const rawBody = await request.text();
  try {
    verifyFormbricksWebhook({
      body: rawBody,
      secret,
      headers: {
        id: request.headers.get("webhook-id"),
        timestamp: request.headers.get("webhook-timestamp"),
        signature: request.headers.get("webhook-signature"),
      },
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid webhook" },
      { status: 401 },
    );
  }

  let payload: FormbricksPayload;
  try {
    payload = JSON.parse(rawBody) as FormbricksPayload;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const result = await processIntake(payload);
    return Response.json(result);
  } catch (error) {
    if (error instanceof IntakeError) {
      if (error.status === 200) return Response.json({ ok: true, ignored: true });
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Formbricks intake failed", error);
    return Response.json({ error: "Intake failed" }, { status: 500 });
  }
}

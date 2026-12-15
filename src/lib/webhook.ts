import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_TOLERANCE_SECONDS = 300;

export type WebhookHeaders = {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
};

export function decodeWebhookSecret(secret: string) {
  const base64 = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  return Buffer.from(base64, "base64");
}

export function signWebhook(input: {
  id: string;
  timestamp: string;
  body: string;
  secret: string;
}) {
  const signed = `${input.id}.${input.timestamp}.${input.body}`;
  return createHmac("sha256", decodeWebhookSecret(input.secret)).update(signed).digest("base64");
}

export function verifyFormbricksWebhook(input: {
  body: string;
  headers: WebhookHeaders;
  secret: string;
  nowSeconds?: number;
}) {
  const { id, timestamp, signature } = input.headers;
  if (!id || !timestamp || !signature) {
    throw new Error("Missing webhook signature headers");
  }
  if (!input.secret) {
    throw new Error("FORMBRICKS_WEBHOOK_SECRET is not configured");
  }

  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const sentAt = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(sentAt) || Math.abs(now - sentAt) > WEBHOOK_TOLERANCE_SECONDS) {
    throw new Error("Webhook timestamp is outside the tolerance window");
  }

  const expected = signWebhook({
    id,
    timestamp,
    body: input.body,
    secret: input.secret,
  });
  const candidates = signature
    .split(" ")
    .map((part) => (part.startsWith("v1,") ? part.slice(3) : part.split(",")[1]))
    .filter((part): part is string => Boolean(part));

  const expectedBuffer = Buffer.from(expected);
  const match = candidates.some((candidate) => {
    const received = Buffer.from(candidate);
    return received.length === expectedBuffer.length && timingSafeEqual(received, expectedBuffer);
  });
  if (!match) {
    throw new Error("Invalid webhook signature");
  }
}

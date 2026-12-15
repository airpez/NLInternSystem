import type { NextRequest } from "next/server";

export function requestOrigin(request: NextRequest) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host || !/^[\w.-]+(?::\d+)?$/.test(host)) return request.nextUrl.origin;
  const forwarded = request.headers.get("x-forwarded-proto");
  const proto = forwarded || request.nextUrl.protocol.replace(":", "") || "http";
  return `${proto}://${host}`;
}

/**
 * Source used to bound login and launch requests.
 * Why: behind a reverse proxy every client shares one peer address, so the forwarded
 * address counts only when that proxy was explicitly trusted.
 */
import { isIP } from "node:net";
import type { RequestContext } from "./request-context.ts";

const plainAddress = (value: string): string => value.trim().replace(/^::ffff:(?=\d+\.)/iu, "");

/** Return the peer address, or the last forwarded hop when the peer is the trusted proxy. */
export function requestSource(ctx: RequestContext): string {
  const request: { readonly socket?: { readonly remoteAddress?: string } } = ctx.req;
  const peer = request.socket?.remoteAddress ?? "unknown";
  const trusted = ctx.runtime.ingress.trustedProxy;
  if (!trusted || plainAddress(peer) !== trusted) return peer;
  const header = ctx.req.headers["x-forwarded-for"];
  const hop = plainAddress((Array.isArray(header) ? header.join(",") : header ?? "").split(",").at(-1) ?? "");
  return isIP(hop) ? hop : peer;
}

const WINDOW_MS = 5 * 60 * 1000;
const MAX_SOURCES = 10_000;
/** Pending LTI launches one source may start per window; far below the shared capacity of 1024. */
export const LTI_LOGINS_PER_SOURCE = 60;
const launchWindows = new WeakMap<object, Map<string, { count: number; resetAt: number }>>();

/** One IPv6 client usually controls a whole /64, so its addresses count as one source. */
export function sourceNetwork(address: string): string {
  const plain = plainAddress(address).split("%")[0]!;
  if (isIP(plain) !== 6) return plain;
  const [head = "", tail] = plain.toLowerCase().split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(":").length + (tail.includes(".") ? 1 : 0) : 0;
    while (groups.length + rest < 8) groups.push("0");
  }
  return `${groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16)).join(":")}::/64`;
}

/** Count one pending LTI launch per network or signed-in user; false means its window is used up. */
export function admitLtiLogin(ctx: RequestContext, userId?: string, now = Date.now()): boolean {
  const windows = launchWindows.get(ctx.runtime.coordination) ?? new Map<string, { count: number; resetAt: number }>();
  launchWindows.set(ctx.runtime.coordination, windows);
  const source = userId === undefined ? sourceNetwork(requestSource(ctx)) : `user:${userId}`;
  const current = windows.get(source);
  if (current && current.resetAt > now) {
    current.count += 1;
    return current.count <= LTI_LOGINS_PER_SOURCE;
  }
  if (windows.size >= MAX_SOURCES) {
    for (const [key, entry] of windows) if (entry.resetAt <= now) windows.delete(key);
    if (windows.size >= MAX_SOURCES) return false;
  }
  windows.set(source, { count: 1, resetAt: now + WINDOW_MS });
  return true;
}

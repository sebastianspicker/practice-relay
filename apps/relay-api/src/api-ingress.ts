/**
 * Browser and Host ingress policy for the Practice Relay API.
 * Why: the lab API must not expose authenticated routes to arbitrary browser origins.
 */
import type { IncomingMessage } from "node:http";
import { isIP } from "node:net";

/** Exact origin and Host names accepted by the API ingress boundary. */
export type ApiIngressPolicy = {
  allowedOrigins: ReadonlySet<string>;
  allowedHosts: ReadonlySet<string>;
  /** Peer address whose X-Forwarded-For header identifies the client for rate limits. */
  trustedProxy?: string;
};

/** Result of checking browser and Host metadata before routing a request. */
export type IngressDecision =
  | { allowed: true; allowedOrigin?: string }
  | { allowed: false; status: 403 | 421; detail: string };

const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "[::1]", "localhost"]);

function csvValues(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

function normalizedOrigin(value: string): string {
  const origin = new URL(value).origin;
  if (origin === "null" || origin !== value) {
    throw new Error("PRACTICE_RELAY_ALLOWED_ORIGINS must contain exact origins");
  }
  return origin;
}

function normalizedHost(value: string): string {
  const candidate = value.toLowerCase();
  const parsed = new URL(`http://${candidate}`);
  if (
    parsed.host !== candidate ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.pathname !== "/"
  ) {
    throw new Error("PRACTICE_RELAY_ALLOWED_HOSTS must contain exact Host values");
  }
  return candidate;
}

function trustedProxyAddress(value: string | undefined): string | undefined {
  const address = value?.trim();
  if (!address) return undefined;
  if (isIP(address) === 0) throw new Error("PRACTICE_RELAY_TRUSTED_PROXY must be one IP address");
  return address;
}

function headerValue(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value.at(0);
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function loopbackHost(host: string): boolean {
  try {
    const parsed = new URL(`http://${host}`);
    const exactAuthority =
      parsed.host === host ||
      (parsed.port === "" && host === `${parsed.hostname}:80`);
    return exactAuthority && LOOPBACK_HOSTNAMES.has(parsed.hostname);
  } catch {
    return false;
  }
}

/** Resolve explicit browser origins and additional Host names from environment. */
export function resolveApiIngressPolicy(
  env: NodeJS.ProcessEnv = process.env,
): ApiIngressPolicy {
  const trustedProxy = trustedProxyAddress(env.PRACTICE_RELAY_TRUSTED_PROXY);
  return {
    ...(trustedProxy && { trustedProxy }),
    allowedOrigins: new Set(
      csvValues(env.PRACTICE_RELAY_ALLOWED_ORIGINS).map(normalizedOrigin),
    ),
    allowedHosts: new Set(
      csvValues(env.PRACTICE_RELAY_ALLOWED_HOSTS).map(normalizedHost),
    ),
  };
}

/** Reject untrusted Host or Origin metadata before a route reads credentials or a body. */
export function checkApiIngress(
  req: IncomingMessage,
  policy: ApiIngressPolicy,
): IngressDecision {
  const hostValue = headerValue(req.headers.host);
  const host = hostValue === undefined ? undefined : hostValue.toLowerCase();
  if (
    host !== undefined &&
    host !== "" &&
    !loopbackHost(host) &&
    !policy.allowedHosts.has(host)
  ) {
    return { allowed: false, status: 421, detail: "untrusted Host header" };
  }

  const origin = headerValue(req.headers.origin);
  if (origin === undefined || origin === "") return { allowed: true };
  if (!policy.allowedOrigins.has(origin)) {
    return { allowed: false, status: 403, detail: "untrusted Origin header" };
  }
  return { allowed: true, allowedOrigin: origin };
}

/** Static-demo boundary: the published page must never offer a sign-in that cannot work. */

/** Return whether a hostname belongs to the hosted GitHub Pages demo surface. */
export function isGitHubPagesHostname(hostname) {
  return typeof hostname === "string" && hostname.toLowerCase().endsWith(".github.io");
}

/** True only for the hosted GitHub Pages surface or an explicit test override. */
export const STATIC_DEMO =
  globalThis.PRACTICE_RELAY_STATIC_DEMO === true ||
  isGitHubPagesHostname(globalThis.location?.hostname);

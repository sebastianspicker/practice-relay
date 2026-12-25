/**
 * Thin OSC adapters for Practice Relay federation with ossia / Max / QLab.
 *
 * WorkRecord projection only. This module is not a show-control runtime.
 * See docs/relay/api-and-contracts.md.
 */

/** Duck-typed WorkRecord slice that avoids a circular import with index.ts. */
export interface OscScoreLike {
  id: string;
  title?: string;
  tracks?: Array<{ id: string; type: string; label?: string; ref?: string }>;
  takes?: Array<{ id: string; label?: string; mediaPath?: string }>;
  preferredTakeId?: string | null;
  regions?: Array<{ id: string; startMs: number; endMs: number; label?: string }>;
  spine?: {
    durationMs?: number;
    regions?: Array<{ id: string; startMs: number; endMs: number; label?: string }>;
  };
}

/** One projected OSC message (address + args + timeline offset). */
export interface OscMessage {
  address: string;
  args: Array<string | number | boolean>;
  tMs: number;
}

/** Compatibility mode for the versioned legacy cue-map wire format. */
export interface OscProjectionOptions {
  mode?: "federation" | "legacy-cue-map";
}

/** Human + machine description of a UDP-oriented payload for external tools. */
export interface OscUdpPayload {
  /** How to consume these messages outside Practice Relay. */
  description: string;
  /** NDJSON: one OscMessage per line (easy for Max/js, Node, Python). */
  jsonLines: string;
  messages: OscMessage[];
}

function regionsOf(score: OscScoreLike) {
  return score.regions ?? score.spine?.regions ?? [];
}

/**
 * Project a WorkRecord-like document into multi-asset OSC messages.
 *
 * Address scheme:
 * - `/practice-relay/{recordId}/region` - region markers
 * - `/practice-relay/{recordId}/track` - track presence (all track types)
 * - `/practice-relay/{recordId}/preferred_take` - preferred take for critique
 */
export function projectOscBundle(
  score: OscScoreLike,
  options: OscProjectionOptions = {},
): OscMessage[] {
  const base = `/practice-relay/${score.id}`;
  const legacy = options.mode === "legacy-cue-map";
  const messages = [
    ...regionMessages(score, base, legacy),
    ...trackMessages(score, base, legacy),
    ...(legacy ? [] : preferredTakeMessages(score, base)),
  ];
  messages.sort((a, b) => a.tMs - b.tMs || (legacy ? 0 : a.address.localeCompare(b.address)));
  return messages;
}

/** Project spine regions into timestamped region notifications. */
function regionMessages(score: OscScoreLike, base: string, legacy: boolean): OscMessage[] {
  return regionsOf(score).map((region) => ({
    tMs: region.startMs,
    address: `${base}/region`,
    args: legacy
      ? [region.id, region.label ?? ""]
      : [region.id, region.label ?? "", region.endMs],
  }));
}

/** Project declared tracks into start-of-document presence notifications. */
function trackMessages(score: OscScoreLike, base: string, legacy: boolean): OscMessage[] {
  const tracks = legacy
    ? (score.tracks ?? []).filter((track) => track.type === "media_cues")
    : (score.tracks ?? []);
  return tracks.map((track) => ({
    tMs: 0,
    address: `${base}/track`,
    args: legacy
      ? [track.id, track.type, track.ref ?? ""]
      : [track.id, track.type, track.ref ?? "", track.label ?? ""],
  }));
}

/** Project the optional selected take as a single metadata notification. */
function preferredTakeMessages(score: OscScoreLike, base: string): OscMessage[] {
  return score.preferredTakeId ? [{ tMs: 0, address: `${base}/preferred_take`, args: [score.preferredTakeId] }] : [];
}

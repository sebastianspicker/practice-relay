/** Type declarations for the browser-safe movement reference reader helpers. */

/** Render an untrusted scalar without emitting terminal control characters. */
export function neutralizeTerminalScalar(value: unknown): string;

/** Motif fields the reference reader consumes. */
export interface MotifLike {
  schemaVersion: string;
  profile: string;
  id: string;
  title?: string;
  completeness?: string;
  items?: Array<{ id: string; symbol: string; order: number; timeAnchor?: object }>;
  musicCoTimeline?: { anchors?: unknown[]; musicxmlRef?: string | null; meiRef?: string | null };
  annotationLinks?: unknown[];
}

/** Read-only summary of one Motif document. */
export interface MotifSummary {
  id: string;
  title: string | null;
  profile: string;
  schemaVersion: string;
  completeness: string | null;
  itemCount: number;
  symbols: Record<string, number>;
  anchorCount: number;
  musicxmlRef: string | null;
  meiRef: string | null;
  annotationLinkCount: number;
}

/** Load a Motif document from a JSON string or object. */
export function loadMotifDocument(jsonStringOrObject: string | object): MotifLike;
/** Build a structured summary of a Motif document. */
export function summarizeMotif(doc: MotifLike): MotifSummary;
/** Format a summary as plain text for terminals and logs. */
export function formatMotifSummary(summary: MotifSummary): string;
/** Parse, summarize, and format in one step. */
export function readMotifSummaryText(jsonStringOrObject: string | object): string;

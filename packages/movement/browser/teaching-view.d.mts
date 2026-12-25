/** Types for the read-only Laban teaching view. */
import type { MotifDocument } from "./contracts.mjs";

/** Render a laban-subset document as an escaped HTML table. */
export function renderLabanSubsetStaffHtml(document: unknown): string;

/** Render the teaching view of a Motif document as escaped HTML, including its known losses. */
export function renderTeachingView(document: MotifDocument): string;

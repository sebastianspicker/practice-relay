/** Types for the shared Motif phrase editor. */
import type { MotifDocument } from "./contracts.mjs";

/** Validation result reported to the host. */
export interface PhraseStatus { valid: boolean; errors: string[]; message?: string }

/** Host callbacks and display options. */
export interface PhraseEditorOptions {
  document: MotifDocument;
  /** Show one button per symbol and open the teaching view, for apps that only edit phrases. */
  palette?: boolean;
  onSelect?: (item: MotifDocument["items"][number]) => void;
  onStatus?: (status: PhraseStatus) => void;
  onChange?: (document: MotifDocument, status: PhraseStatus) => void;
}

/** Read seconds and return the millisecond anchor the document stores. */
export function secondsToAnchor(value: string): number | undefined;

/** Mount the editor; the host element must be empty and use the packaged styles. */
export function mountPhraseEditor(host: HTMLElement, options: PhraseEditorOptions): {
  getDocument(): MotifDocument;
  setDocument(document: MotifDocument): void;
  destroy(): void;
};

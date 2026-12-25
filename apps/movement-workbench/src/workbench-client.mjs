/** Workbench browser wiring: the shared phrase editor plus one saved copy in this browser. */
import { loadMotif } from "@practice-relay/movement/browser/authoring";
import { mountPhraseEditor } from "@practice-relay/movement/browser/phrase-editor";
import { loadSession, saveSession } from "./session-store.mjs";

/** Read the document embedded in the page. */
export function readDocumentFromShell(document) {
  const payload = document.querySelector("#motif-document");
  if (!payload) throw new Error("The page contains no phrase.");
  return loadMotif(payload.textContent);
}

/** Wire the page; storage and confirmation are injected so tests need no browser. */
export function initializeWorkbench(document, {
  storage = () => globalThis.localStorage,
  confirm = (message) => globalThis.confirm(message),
  mount = mountPhraseEditor,
} = {}) {
  const status = document.querySelector("#workbench-status");
  const save = document.querySelector('[data-action="session-save"]');
  let unsaved = false;
  const announce = (message) => { status.textContent = message; };
  const showTitle = (phrase) => { document.querySelector("#motif-title").textContent = phrase.title ?? "Untitled phrase"; };
  const editor = mount(document.querySelector("#phrase"), {
    document: readDocumentFromShell(document),
    palette: true,
    onStatus: ({ valid }) => { save.disabled = !valid; },
    onChange(phrase) { unsaved = true; showTitle(phrase); announce("Unsaved changes."); },
  });
  /** Never replace something the user has not agreed to lose. */
  const mayReplace = (previous, next, question) => !previous || JSON.stringify(previous) === JSON.stringify(next) || confirm(question);
  const attempt = (run) => {
    try { run(); } catch (error) { announce(`That did not work: ${error.message}`); }
  };
  /** An unreadable saved copy still counts as something to ask about before overwriting. */
  const storedCopy = () => { try { return loadSession(storage()); } catch { return { unreadable: true }; } };

  save.addEventListener("click", () => attempt(() => {
    const phrase = editor.getDocument();
    const previous = storedCopy();
    if (previous?.id !== phrase.id && !mayReplace(previous, phrase, "Replace the other phrase that is saved in this browser?")) return;
    saveSession(storage(), phrase);
    unsaved = false; announce("Saved in this browser.");
  }));
  document.querySelector('[data-action="session-load"]').addEventListener("click", () => attempt(() => {
    const restored = loadSession(storage());
    if (!restored) { announce("No saved copy in this browser."); return; }
    if (unsaved && !mayReplace(editor.getDocument(), restored, "Replace your unsaved changes with the saved copy?")) return;
    editor.setDocument(restored);
    unsaved = false; showTitle(restored); announce("Saved copy restored.");
  }));
  return { editor, hasUnsavedChanges: () => unsaved };
}

if (typeof document !== "undefined") {
  try {
    const workbench = initializeWorkbench(document);
    globalThis.addEventListener("beforeunload", (event) => {
      if (workbench.hasUnsavedChanges()) event.preventDefault();
    });
  } catch (error) {
    document.querySelector("#workbench-status").textContent = `The phrase could not be opened: ${error.message}`;
  }
}

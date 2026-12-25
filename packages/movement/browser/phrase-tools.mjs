/** Phrase actions, file access, and the read-only teaching view. */
import { emitMotif, loadMotif, MAX_MOTIF_BYTES } from "./authoring.mjs";
import { renderTeachingView } from "./teaching-view.mjs";

/** Mount optional operations without browser persistence or background network activity. */
export function mountPhraseTools(regions, options) {
  let disposed = false;
  const { actions, files: host } = regions;
  const { ownerDocument } = host;
  actions.innerHTML = `${options.symbols.length ? '<h3 id="motif-palette-title">Add a symbol</h3><div class="motif-palette" role="group" aria-labelledby="motif-palette-title"></div>' : ""}
    <div class="motif-actions" role="group" aria-label="Edit the phrase">${options.symbols.length ? "" : '<button type="button" data-action="add">Add symbol</button>'}<button type="button" data-action="remove">Remove</button><button type="button" data-action="earlier">Move earlier</button><button type="button" data-action="later">Move later</button><button type="button" data-action="undo">Undo</button><button type="button" data-action="redo">Redo</button></div>`;
  for (const { id, label } of options.symbols) {
    const button = ownerDocument.createElement("button");
    button.type = "button"; button.dataset.action = "add"; button.dataset.symbol = id; button.textContent = label;
    actions.querySelector(".motif-palette").append(button);
  }
  host.innerHTML = `<div class="motif-file-actions"><label class="file-button">Open phrase file<input type="file" accept=".json,application/json"></label><button type="button" data-export>Download phrase file</button></div>
    <p class="help">Motif JSON, up to 2 MiB.</p><p class="motif-import-status" role="status"></p>
    <details class="teaching-view"${options.showTeachingView ? " open" : ""}><summary>Laban teaching view</summary><div data-teaching-view></div></details>`;
  const action = (name) => actions.querySelector(`[data-action="${name}"]`);
  actions.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => options.onAction(button.dataset.action, button.dataset.symbol));
  });
  host.querySelector("[data-export]").addEventListener("click", () => {
    if (!options.isValid()) return;
    const blob = new Blob([emitMotif(options.getDocument())], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = ownerDocument.createElement("a");
    link.href = url; link.download = `${String(options.getDocument().id ?? "movement").replaceAll(/[^\w.-]+/gu, "-")}.motif.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const input = host.querySelector('input[type="file"]');
  input.addEventListener("change", async () => {
    const file = input.files?.[0]; if (!file) return;
    const message = host.querySelector(".motif-import-status");
    input.disabled = true; message.textContent = "Reading the file…";
    try {
      if (file.size > MAX_MOTIF_BYTES) throw new Error("The file is larger than 2 MiB.");
      const document = loadMotif(await file.text());
      if (disposed) return;
      options.onImport(document); message.textContent = `${file.name} opened.`;
    } catch (error) {
      if (!disposed) message.textContent = `The file was not opened. ${error.message}`;
    } finally { if (!disposed) { input.disabled = false; input.value = ""; } }
  });
  return {
    setValid(valid) { host.querySelector("[data-export]").disabled = !valid; },
    refresh(document, state) {
      action("undo").disabled = !state.canUndo;
      action("redo").disabled = !state.canRedo;
      action("remove").disabled = !document.items.length;
      const ordered = document.items.map((item, index) => ({ item, index })).sort((a, b) => a.item.order - b.item.order);
      const position = ordered.findIndex(({ index }) => index === state.selected);
      action("earlier").disabled = position <= 0;
      action("later").disabled = position < 0 || position === ordered.length - 1;
      host.querySelector("[data-teaching-view]").innerHTML = renderTeachingView(document);
    },
    destroy() { disposed = true; },
  };
}

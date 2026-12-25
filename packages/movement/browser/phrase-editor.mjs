/** Motif phrase editor shared by browser apps; state stays in memory until the host saves it. */
import {
  appendMotifItem, createMotifHistory, loadMotif, moveMotifItem,
  parseTimeAnchor, removeMotifItem, updateMotifItem,
} from "./authoring.mjs";
import { mountPhraseTools } from "./phrase-tools.mjs";
import { MOTIF_SYMBOL_IDS, symbolLabel } from "./vocabulary.mjs";

const seconds = (tMs) => String(Number((tMs / 1000).toFixed(6)));

/** Read seconds with a point or comma; the document keeps milliseconds. */
export function secondsToAnchor(value) {
  const text = String(value).trim().replace(",", ".");
  if (!text) return undefined;
  if (!/^-?\d+(?:\.\d+)?$/u.test(text)) throw new Error("Enter the time in seconds, for example 4.2, or leave it empty.");
  return parseTimeAnchor(String(Number((Number(text) * 1000).toFixed(3))));
}

/** Mount a keyboard-accessible editor and return its isolated document lifecycle. */
export function mountPhraseEditor(host, options) {
  const history = createMotifHistory(options.document);
  let selected = history.get().items.length > 1 ? 1 : 0;
  let invalid = null;
  let destroyed = false;
  let typing = false;
  let tools;
  host.classList.add("phrase-editor");
  host.innerHTML = `<h2>Motif phrase</h2>
    <div class="motif-actions-host"></div>
    <div class="motif-sequence"><ol class="motif-items" aria-label="Symbols in order"></ol><div class="motif-ruler" aria-hidden="true"><span class="ruler-start"></span><span class="ruler-end"></span></div></div>
    <div class="motif-properties"><label>Selected symbol<select data-field="symbol"></select></label><label>Starts at (seconds)<input data-field="time" type="text" inputmode="decimal" placeholder="Not set" aria-describedby="motif-validation"></label><label>How complete is the phrase?<select data-field="completeness"><option value="sketch">Sketch</option><option value="partial">Partial</option><option value="complete">Complete</option></select></label></div>
    <p id="motif-validation" class="motif-validation" role="status"></p>
    <div class="motif-tools-host"></div>`;
  const query = (selector) => host.querySelector(selector);
  const symbol = query('[data-field="symbol"]');
  const time = query('[data-field="time"]');
  const completeness = query('[data-field="completeness"]');
  MOTIF_SYMBOL_IDS.forEach((id) => {
    const option = host.ownerDocument.createElement("option");
    option.value = id; option.textContent = symbolLabel(id); symbol.append(option);
  });

  function status(error) {
    invalid = error;
    const errors = error ? [error.message] : [];
    const message = error ? error.message : "";
    query(".motif-validation").textContent = message;
    query(".motif-validation").classList.toggle("is-error", !!error);
    time.setAttribute("aria-invalid", String(!!error));
    tools?.setValid(!error);
    options.onStatus?.({ valid: !error, errors, message });
    return { valid: !error, errors };
  }

  function publish(error = null) {
    options.onChange?.(history.get(), status(error));
  }

  function renderItems(document) {
    const list = query(".motif-items"); list.replaceChildren();
    const ordered = document.items.map((item, index) => ({ item, index }))
      .sort((a, b) => a.item.order - b.item.order);
    ordered.forEach(({ item, index }, order) => {
      const li = host.ownerDocument.createElement("li");
      const button = host.ownerDocument.createElement("button");
      button.type = "button"; button.className = "motif-tile";
      button.setAttribute("aria-pressed", String(index === selected));
      const parts = [String(order + 1), symbolLabel(item.symbol), item.timeAnchor?.tMs === undefined ? "No time" : `${seconds(item.timeAnchor.tMs)} s`];
      parts.forEach((text) => { const span = host.ownerDocument.createElement("span"); span.textContent = text; button.append(span); });
      button.addEventListener("click", () => {
        if (invalid) { time.focus(); return; }
        selected = index; render(); options.onSelect?.(structuredClone(item));
        queryAllTiles()[order]?.focus();
      });
      li.append(button); list.append(li);
    });
    if (!ordered.length) {
      const empty = host.ownerDocument.createElement("li");
      empty.className = "motif-empty"; empty.textContent = "The phrase is empty. Add a symbol to begin."; list.append(empty);
    }
    renderRuler(ordered);
  }

  /** Place one tick per anchored symbol at its true proportional time; decoration never stands in for data. */
  function renderRuler(ordered) {
    const ruler = query(".motif-ruler");
    ruler.querySelectorAll(".ruler-tick").forEach((tick) => tick.remove());
    const anchored = ordered.map((entry, order) => ({ ...entry, order })).filter(({ item }) => Number.isFinite(item.timeAnchor?.tMs));
    const times = anchored.map(({ item }) => item.timeAnchor.tMs);
    const start = Math.min(0, ...times);
    const end = Math.max(0, ...times);
    ruler.hidden = !anchored.length;
    query(".ruler-start").textContent = `${seconds(start)} s`;
    query(".ruler-end").textContent = `${seconds(end)} s`;
    for (const { item, index, order } of anchored) {
      const tick = host.ownerDocument.createElement("span");
      tick.className = "ruler-tick";
      tick.textContent = String(order + 1);
      tick.style.setProperty("--at", `${end > start ? ((item.timeAnchor.tMs - start) / (end - start)) * 100 : 0}%`);
      if (index === selected) tick.dataset.selected = "";
      ruler.append(tick);
    }
  }

  function queryAllTiles() { return host.querySelectorAll(".motif-tile"); }

  function render() {
    typing = false;
    const document = history.get();
    if (!document.items[selected]) selected = Math.max(0, document.items.length - 1);
    const item = document.items[selected];
    renderItems(document);
    symbol.disabled = !item; time.disabled = !item;
    symbol.value = item?.symbol ?? ""; time.value = item?.timeAnchor?.tMs === undefined ? "" : seconds(item.timeAnchor.tMs);
    completeness.value = document.completeness;
    tools.refresh(document, { selected, canUndo: history.canUndo(), canRedo: history.canRedo() });
    status(null);
  }

  function commit(operation) {
    try { history.push(operation(history.get())); render(); publish(); }
    catch (error) { publish(error); }
  }

  symbol.addEventListener("change", () => {
    if (invalid) { symbol.value = history.get().items[selected]?.symbol ?? ""; time.focus(); return; }
    commit((document) => updateMotifItem(document, selected, { symbol: symbol.value }));
  });
  time.addEventListener("blur", () => { typing = false; });
  time.addEventListener("input", () => {
    try {
      const tMs = secondsToAnchor(time.value);
      const document = history.get();
      const anchor = { ...document.items[selected].timeAnchor };
      if (tMs === undefined) delete anchor.tMs; else anchor.tMs = tMs;
      const next = updateMotifItem(document, selected, { timeAnchor: anchor });
      if (typing) history.replace(next); else history.push(next);
      typing = true;
      renderItems(history.get());
      tools.refresh(history.get(), { selected, canUndo: history.canUndo(), canRedo: history.canRedo() });
      publish();
    } catch (error) { publish(error); }
  });
  completeness.addEventListener("change", () => {
    if (invalid) { completeness.value = history.get().completeness; time.focus(); return; }
    commit((document) => loadMotif({ ...document, completeness: completeness.value }));
  });

  tools = mountPhraseTools({ actions: query(".motif-actions-host"), files: query(".motif-tools-host") }, {
    symbols: options.palette ? MOTIF_SYMBOL_IDS.map((id) => ({ id, label: symbolLabel(id) })) : [],
    showTeachingView: options.palette === true,
    getDocument: () => history.get(),
    isValid: () => !invalid,
    onImport(document) { if (destroyed) return; history.push(document); selected = document.items.length > 1 ? 1 : 0; render(); publish(); },
    onAction(action, chosen) {
      if (action === "undo" || action === "redo") {
        const identity = history.get().items[selected]?.id;
        const restored = history[action]();
        const position = restored.items.findIndex((item) => item.id === identity);
        if (position >= 0) selected = position;
        render(); publish(); return;
      }
      if (invalid) { time.focus(); return; }
      if (action === "add") commit((document) => { const next = appendMotifItem(document, crypto.randomUUID(), chosen); selected = next.items.length - 1; return next; });
      if (action === "remove") commit((document) => removeMotifItem(document, selected));
      if (action === "earlier" || action === "later") commit((document) => {
        const item = document.items[selected];
        const next = moveMotifItem(document, selected, action === "earlier" ? -1 : 1);
        selected = next.items.findIndex((entry) => entry.id === item.id); return next;
      });
    },
  });
  render();
  return {
    getDocument: () => history.get(),
    setDocument(document) { history.reset(document); selected = document.items.length > 1 ? 1 : 0; render(); },
    destroy() { destroyed = true; tools.destroy(); host.replaceChildren(); host.classList.remove("phrase-editor"); },
  };
}

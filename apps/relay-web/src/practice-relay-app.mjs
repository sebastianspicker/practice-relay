/** Practice Relay workspace; record authority stays in the API. */
import { mountPhraseEditor } from "@practice-relay/movement/browser/phrase-editor";
import { createWorkspaceState } from "./data/workspace-state.mjs";
import { fallbackRecords } from "./data/fallback-records.mjs";
import { studioMotif, studioRecord, studioUse } from "./data/studio-demo.mjs";
import { STATIC_DEMO } from "./demo-mode.mjs";
import { renderRecord } from "./render/record.mjs";
import { renderRecordIndexHtml } from "./render/record-index.mjs";
import { bindAttachment } from "./studio/attachment.mjs";
import { createHandoff, downloadText } from "./studio/handoff.mjs";
import { mountReferenceMedia } from "./studio/reference-media.mjs";
import { EXPORT_ROLES } from "./studio/role-gates.mjs";
import { BRAND } from "./shell.mjs";
import { profileLabel, roleLabel } from "./ui/labels.mjs";
import { plainError } from "./ui/sentences.mjs";

/** Configured API origin; deployments may set this global before the entry loads. */
export const API_BASE = globalThis.PRACTICE_RELAY_API_BASE ?? "http://localhost:8787";
const TAB_NAMES = { handoff: "Handoff", evidence: "Evidence", movement: "Movement" };
const byId = id => document.getElementById(id);
const drafts = new Map();
const unsavedIds = new Set();
let editor;
let media;
let mountedId;
let tab = "handoff";
let valid = false;
let filterTimer;
let mountEpoch = 0;
/** Whether the phrase stored in the record is in the editor: ready, loading, failed, or external. */
let storedPhrase = "ready";
let listPhase = "loading";
let rescued;

const controller = createWorkspaceState(API_BASE, {
  changed: () => renderSession(),
  expired: () => {
    byId("account-error").textContent = "You have been signed out. Sign in again. Unsaved changes were cleared.";
    byId("login-user").focus();
  },
});
const state = controller.state;
const selected = () => state.selected;
const hasDraft = () => unsavedIds.has(selected()?.id);

const handoff = createHandoff({
  host: byId("handoff-panel"), controller, getRecord: selected, isDemo: () => state.demo, getRole: role, status, hasDraft,
  goMovement: () => changeTab("movement"),
  onRecord: renderEvidence,
  refresh: () => controller.refresh(),
});
const attachment = bindAttachment({
  controller, getEditor: () => editor, isValid: () => valid, status,
  onComplete(saved, watching) {
    const { id } = selected();
    // Edits made while the save was running stay an unsaved draft.
    if (JSON.stringify(editor.getDocument()) === JSON.stringify(saved)) { drafts.set(id, saved); unsavedIds.delete(id); }
    showStoredPhrase("ready"); renderEvidence(); handoff.invalidate(); handoff.render();
    if (!watching) return;
    changeTab("handoff");
    byId("handoff-panel").querySelector(".verdict h2")?.focus();
  },
});

/** Publish persistent, accessible feedback. */
function status(message, kind = "info") {
  byId("status").textContent = message; byId("status").dataset.kind = kind;
}

/** Report a failed read or command unless a newer request replaced it. */
function fail(error) {
  if (error.name !== "AbortError") status(plainError(error), "error");
}

/** Read the membership role in the open record; a display name is never an authorization. */
function role() {
  if (state.demo) return "faculty";
  return selected()?.members.find(member => member.userId === state.session?.userId)?.role ?? "member";
}

/** Show the one view that fits the session: sign-in, list, or record. */
function showView(name) {
  for (const view of ["signin", "records", "record"]) byId(`${view}-view`).hidden = view !== name;
  byId("choose-record").hidden = name === "signin" || name === "records";
  if (name !== "record") document.title = `${name === "signin" ? "Sign in" : "Records"} – ${BRAND}`;
}

/** Show one task of the open record. */
function changeTab(name) {
  tab = name;
  for (const button of document.querySelectorAll("[data-tab]")) {
    if (button.dataset.tab === name) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
  }
  for (const panel of Object.keys(TAB_NAMES)) byId(`${panel}-panel`).hidden = panel !== name;
  if (name === "handoff") handoff.update();
  document.title = `${selected()?.title ?? "Record"} – ${TAB_NAMES[name]} – ${BRAND}`;
  if (document.activeElement?.closest("[hidden]")) document.querySelector(`[data-tab="${name}"]`).focus();
}

function renderEvidence() { byId("evidence-panel").innerHTML = renderRecord(selected()); }

function renderIndex() {
  byId("records").innerHTML = renderRecordIndexHtml(state.summaries, state.demo ? byId("record-filter").value : state.query, state.demo ? "ready" : listPhase);
}

/** Say what is unsaved and why the phrase can or cannot be added. */
function renderDraftState() {
  const mayAdd = EXPORT_ROLES.includes(role());
  const loading = storedPhrase === "loading";
  byId("use-in-handoff").disabled = !valid || !mayAdd || loading || (storedPhrase !== "ready" && !hasDraft());
  byId("document-status").textContent = !mayAdd ? "Your role on this record does not allow adding evidence."
    : loading ? "Opening the stored phrase…" : !valid ? "Correct the time first." : hasDraft() ? "Changed since it was last saved." : "No unsaved changes.";
  byId("workspace-scope").hidden = !unsavedIds.size;
}

/** Keep the editor locked while the stored phrase loads, and say so when it cannot be shown. */
function showStoredPhrase(phase, message = "") {
  storedPhrase = phase;
  byId("movement-editor").inert = phase === "loading";
  byId("phrase-notice").hidden = !message;
  byId("phrase-notice-text").textContent = message;
  byId("phrase-retry").hidden = phase !== "failed";
  renderDraftState();
}

/** Keep an unsaved phrase downloadable after access to its record ended. */
function loseRecord() {
  const title = byId("project-title").textContent;
  if (unsavedIds.delete(mountedId)) {
    rescued = drafts.get(mountedId);
    byId("rescue-text").textContent = `You can no longer open “${title}”. Your phrase was not added to it.`;
    byId("rescue").hidden = false;
  }
  drafts.delete(mountedId);
  unmount(); showView("records"); byId("records-title").focus();
  byId("workspace-scope").hidden = !unsavedIds.size && !rescued;
  status(`You can no longer open “${title}”.`, "error");
}

function clearRescue() { rescued = undefined; byId("rescue").hidden = true; byId("workspace-scope").hidden = !unsavedIds.size; }

/** Update session controls without remounting a draft on a background record refresh. */
function renderSession() {
  const active = state.demo || Boolean(state.session);
  byId("session-user").textContent = state.demo ? "" : state.session ? `${state.session.displayName ?? state.session.userId}${selected() ? `, ${roleLabel(role())}` : ""}` : "";
  byId("demo-notice").hidden = !state.demo;
  byId("logout").hidden = !active || (STATIC_DEMO && state.demo);
  byId("logout").textContent = state.demo ? "Leave demo" : "Sign out";
  byId("load-more").hidden = !state.nextCursor;
  byId("refresh-records").hidden = state.demo;
  byId("refresh-record").hidden = state.demo;
  renderIndex();
  if (!active) closeSession();
  else if (!selected() && mountedId) loseRecord();
  if (selected()) renderHeading(selected());
}

function renderHeading(record) {
  byId("project-title").textContent = record.title;
  byId("project-subtitle").textContent = [profileLabel(record.profile), record.versions.at(-1)?.name ?? `Revision ${record.revision}`].join(", ");
}

/** Remove one record's private content from the page. */
function unmount() {
  mountEpoch += 1; mountedId = undefined; valid = false;
  editor?.destroy(); media?.destroy(); editor = null; media = null;
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  for (const id of ["evidence-panel", "attach-subjects", "reference-media"]) byId(id).replaceChildren();
  byId("project-title").textContent = ""; byId("project-subtitle").textContent = "";
  handoff.reset();
}

function closeSession() {
  drafts.clear(); unsavedIds.clear(); clearRescue(); listPhase = "loading";
  if (mountedId) unmount();
  byId("login-password").value = ""; byId("record-filter").value = ""; byId("workspace-scope").hidden = true;
  showView("signin");
}

/** Create a valid empty draft without copying demo content into real records. */
function emptyDocument(record) {
  return { schemaVersion: "0.2.0", profile: "mvei-motif", id: `movement-${record.id}`, completeness: "sketch", items: [] };
}

/** Open only an API-owned media reference, without forwarding credentials to external URLs. */
async function loadStoredDocument(record, current) {
  if (state.demo || !record.motion?.ref || unsavedIds.has(record.id)) { showStoredPhrase("ready"); return; }
  showStoredPhrase("loading");
  try {
    const url = new URL(record.motion.ref, API_BASE);
    if (url.origin !== new URL(API_BASE).origin || !url.pathname.startsWith("/media/")) {
      showStoredPhrase("external", "The phrase in this record is stored elsewhere. Open its file here to edit it. A phrase you add becomes the current one.");
      return;
    }
    const blob = await controller.request(url.pathname, { responseType: "blob" });
    if (blob.size > 2 * 1024 * 1024) throw new Error("The stored phrase is larger than 2 MiB.");
    const stored = JSON.parse(await blob.text());
    if (current !== mountEpoch) return;
    editor.setDocument(stored);
    drafts.set(record.id, stored);
    byId("document-name").textContent = `${stored.id}.motif.json`;
    showStoredPhrase("ready");
  } catch (error) {
    if (current === mountEpoch) showStoredPhrase("failed", `The stored phrase could not be opened. ${plainError(error)} A phrase you add now becomes the current one.`);
  }
}

/** Open one record, isolating private media, drafts and results across records. */
function mountSelected(preset) {
  unmount();
  const current = mountEpoch;
  const record = selected();
  mountedId = record.id;
  showView("record"); renderSession(); renderEvidence();
  media = mountReferenceMedia(byId("reference-media"), { record, demo: state.demo, request: (...args) => controller.request(...args), onStatus: status });
  const kept = state.demo || unsavedIds.has(record.id) ? drafts.get(record.id) : undefined;
  const phrase = kept ?? (state.demo && record.id === studioRecord.id ? structuredClone(studioMotif) : emptyDocument(record));
  byId("document-name").textContent = `${phrase.id}.motif.json`;
  editor = mountPhraseEditor(byId("movement-editor"), {
    document: phrase,
    onSelect: item => media?.seek(item),
    onStatus(result) { valid = result.valid; renderDraftState(); },
    onChange(document, result) {
      valid = result.valid; unsavedIds.add(record.id); drafts.set(record.id, document);
      byId("document-name").textContent = `${document.id}.motif.json`;
      handoff.invalidate(); renderDraftState();
    },
  });
  handoff.reset(preset); changeTab("handoff");
  void loadStoredDocument(record, current);
}

/** Load the record list; errors stay visible in that view and never switch to demo data. */
async function loadRecords(append = false) {
  status("Loading records…");
  try {
    await controller.list(byId("record-filter").value, append);
    listPhase = "ready"; renderIndex(); status("");
  } catch (error) {
    if (error.name !== "AbortError" && listPhase === "loading") { listPhase = "failed"; renderIndex(); }
    fail(error);
  }
}

/** Read the open record again, so decisions and phrases added by others appear. */
async function reloadRecord() {
  if (state.demo || !state.session || !selected()) return;
  const { id, motion, revision } = selected();
  status("Reloading the record…");
  try {
    await controller.refresh();
    if (selected()?.id !== id) return;
    if (selected().revision !== revision) { renderEvidence(); handoff.invalidate(); handoff.render(); }
    if (selected().motion?.ref !== motion?.ref) void loadStoredDocument(selected(), mountEpoch);
    status("Record is up to date.");
  } catch (error) { if (selected()) fail(error); }
}

/** Open the list and move focus to its heading. */
function showRecords() { renderIndex(); showView("records"); byId("records-title").focus(); }

/** Start the demo with isolated copies and open the record that shows a missing decision. */
function openDemo() {
  closeSession(); controller.demo(structuredClone([studioRecord, ...fallbackRecords]));
  state.selected = state.summaries[0];
  mountSelected(studioUse); status("");
}

for (const button of document.querySelectorAll("[data-tab]")) button.addEventListener("click", () => { status(""); changeTab(button.dataset.tab); });
for (const button of document.querySelectorAll("[data-close]")) button.addEventListener("click", () => byId(button.dataset.close).close());
byId("choose-record").addEventListener("click", () => { status(""); showRecords(); });
byId("use-in-handoff").addEventListener("click", attachment.open);
byId("open-demo").addEventListener("click", () => { openDemo(); byId("project-title").focus(); });
byId("logout").addEventListener("click", () => {
  if ((unsavedIds.size || rescued) && !globalThis.confirm("Unsaved phrase changes will be lost. Continue?")) return;
  controller.logout(); byId("account-error").textContent = ""; status(""); byId("signin-title").focus();
});
byId("login-form").addEventListener("submit", async event => {
  event.preventDefault();
  const button = event.target.querySelector('[type="submit"]'); button.disabled = true;
  byId("account-error").textContent = "";
  try {
    await controller.login(byId("login-user").value.trim(), byId("login-password").value);
    byId("login-password").value = "";
    showRecords(); await loadRecords();
  } catch (error) { if (error.name !== "AbortError") byId("account-error").textContent = plainError(error); }
  finally { button.disabled = false; }
});
byId("records").addEventListener("click", async event => {
  const button = event.target.closest("[data-record]");
  const summary = state.summaries.find(record => String(record.id) === button?.dataset.record);
  if (!summary) return;
  clearTimeout(filterTimer);
  if (String(summary.id) === mountedId) { showView("record"); changeTab(tab); byId("project-title").focus(); await reloadRecord(); return; }
  if (!valid && editor) { showView("record"); changeTab("movement"); status("Correct the time in this phrase before you open another record.", "error"); return; }
  status("Opening the record…"); button.disabled = true;
  try {
    if (state.demo) state.selected = summary; else await controller.select(summary);
    mountSelected(); status(""); byId("project-title").focus();
  } catch (error) { fail(error); }
  finally { button.disabled = false; }
});
byId("record-filter").addEventListener("input", () => {
  clearTimeout(filterTimer);
  if (state.demo) renderIndex(); else if (state.session) filterTimer = setTimeout(() => void loadRecords(), 250);
});
byId("load-more").addEventListener("click", () => void loadRecords(true));
byId("refresh-records").addEventListener("click", () => void loadRecords());
byId("refresh-record").addEventListener("click", () => void reloadRecord());
byId("phrase-retry").addEventListener("click", () => void loadStoredDocument(selected(), mountEpoch));
byId("rescue-download").addEventListener("click", () => {
  downloadText(JSON.stringify(rescued, null, 2), `${rescued.id}.motif.json`);
  clearRescue(); status("Download started.", "success");
});
window.addEventListener("beforeunload", event => { if (unsavedIds.size || rescued) { event.preventDefault(); event.returnValue = ""; } });
byId("login-form").parentElement.hidden = STATIC_DEMO;
renderSession();
if (STATIC_DEMO || new URLSearchParams(location.search).get("demo") === "1") openDemo();

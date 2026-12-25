/** Handoff view: choose one exact use, see the verdict, record decisions, create the description. */
import { addPolicy, exportEvidence } from "../data/studio-operations.mjs";
import { simulateEvidenceExport } from "../data/studio-demo.mjs";
import { assessHandoff, recordedUses } from "../data/permissions.mjs";
import { listNames, useLabel } from "../ui/labels.mjs";
import { plainError } from "../ui/sentences.mjs";
import { renderMatrix, renderResult, renderUseChooser, renderVerdict, verdictText, verdictTone } from "./handoff-render.mjs";
import { EXPORT_ROLES, POLICY_MANAGER_ROLES } from "./role-gates.mjs";

const NO_USE = Object.freeze({ purpose: "", destination: "" });

/** Download the returned bytes locally, never implying remote delivery. */
export function downloadText(text, filename, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Name the members who can record decisions. */
export function staffNames(record) {
  return record.members.filter((member) => POLICY_MANAGER_ROLES.includes(member.role)).map((member) => member.label ?? member.name ?? member.userId);
}

/** Bind the handoff view and the decision dialog. */
export function createHandoff({ host, controller, getRecord, isDemo, getRole, status, goMovement, onRecord, refresh, hasDraft = () => false }) {
  const dialog = document.getElementById("decision-dialog");
  const form = document.getElementById("decision-form");
  const narrow = globalThis.matchMedia("(max-width: 640px)");
  let use = NO_USE;
  let other = false;
  let result = null;
  let serverReasons = [];
  let subjectId = null;
  let epoch = 0;
  let saving = false;
  let asking = false;
  const region = (name) => host.querySelector(`[data-region="${name}"]`);

  const context = () => ({
    use, serverReasons, demo: isDemo(), staff: staffNames(getRecord()),
    canManage: POLICY_MANAGER_ROLES.includes(getRole()), canExport: EXPORT_ROLES.includes(getRole()),
  });

  /** Refresh verdict and matrix without touching the chooser, so focus stays where it is. */
  function update({ announce = false } = {}) {
    const record = getRecord();
    if (!record || !region("verdict")) return;
    const assessment = assessHandoff(record, use);
    const verdict = region("verdict");
    verdict.dataset.tone = result ? "done" : assessment.state === "ready" && serverReasons.length ? "denied" : verdictTone(assessment);
    verdict.innerHTML = result ? renderResult({ use, result, demo: isDemo() }) : renderVerdict(assessment, context());
    region("draft").hidden = !hasDraft();
    region("matrix").innerHTML = renderMatrix(assessment, context(), narrow.matches);
    if (announce) region("announcer").textContent = verdictText(assessment, context());
  }

  function render() {
    const record = getRecord();
    if (!record) { host.replaceChildren(); return; }
    host.innerHTML = `${renderUseChooser(recordedUses(record), use, other)}
      <div class="draft-note" data-region="draft" hidden><p>Your changed phrase is not part of this handoff yet.</p><button class="link" type="button" data-movement>Add it to the evidence first</button></div>
      <p class="visually-hidden" role="status" data-region="announcer"></p>
      <section class="verdict" data-region="verdict"></section>
      <section class="matrix-section" data-region="matrix"></section>`;
    update();
  }

  /** Drop an earlier answer; a request still running may no longer change this view. */
  function supersede() {
    epoch += 1; result = null; serverReasons = [];
    if (asking) { asking = false; status(""); }
  }

  function setUse(next, { announce = true } = {}) {
    supersede(); use = next;
    const stored = host.querySelector("#use-stored");
    stored.hidden = !use.purpose || !use.destination;
    const [purpose, destination] = stored.querySelectorAll("code");
    purpose.textContent = use.purpose; destination.textContent = use.destination;
    update({ announce });
  }

  async function createDescription(button) {
    supersede();
    const current = epoch;
    asking = true; button.disabled = true;
    status("Asking the record service…");
    try {
      const value = isDemo() ? simulateEvidenceExport(getRecord(), use) : await exportEvidence(controller, use);
      if (current !== epoch) return;
      result = value.decision.allowed ? value : null;
      status(result ? "File created. Nothing was sent." : "The handoff is blocked.", result ? "success" : "error");
    } catch (error) {
      if (current !== epoch || error.name === "AbortError") return;
      const reasons = error.payload?.decision?.reasons ?? [];
      // The record changed after it was loaded; show its current permissions beside the refusal.
      if (reasons.length) await refresh().catch(() => undefined);
      if (current !== epoch || !getRecord()) return;
      serverReasons = reasons;
      if (reasons.length) { onRecord(); render(); }
      status(serverReasons.length ? "The handoff is blocked." : plainError(error), "error");
    } finally {
      if (current === epoch) { asking = false; update(); region("verdict")?.querySelector("h2")?.focus(); }
    }
  }

  /** Open the decision form with person, purpose and recipient already fixed. */
  function openDecision(id) {
    const column = assessHandoff(getRecord(), use).columns.find((item) => item.subject.id === id);
    if (!column) return;
    subjectId = id;
    form.reset();
    const name = column.subject.label ?? id;
    document.getElementById("decision-title").textContent = `${name}’s decision`;
    document.getElementById("decision-use").textContent = `${useLabel(use)}. It applies to ${listNames(column.items.map((item) => item.name ?? item.id))}.`;
    document.getElementById("decision-final-text").textContent = `I understand that this is final. ${name} cannot be recorded as granting this use later.`;
    document.getElementById("decision-error").textContent = "";
    form.elements.state[0].closest("label").hidden = column.state === "granted";
    showFinal();
    dialog.showModal();
  }

  function showFinal() {
    const final = ["denied", "withdrawn"].includes(form.elements.state.value);
    document.getElementById("decision-final").hidden = !final;
    form.elements.confirmed.required = final;
    if (!final) form.elements.confirmed.checked = false;
  }

  async function saveDecision(event) {
    event.preventDefault();
    if (saving || !subjectId) return;
    const recordId = getRecord()?.id;
    const evidenceRef = form.elements.evidenceRef.value.trim();
    const policy = { representedSubjectId: subjectId, purpose: use.purpose, destination: use.destination, state: form.elements.state.value, ...(evidenceRef && { evidenceRef }) };
    const submit = form.querySelector('[type="submit"]');
    saving = true; submit.disabled = true;
    try {
      if (isDemo()) getRecord().policies.push({ ...policy, id: `demo-${crypto.randomUUID()}`, createdAt: new Date().toISOString() });
      else await addPolicy(controller, policy);
      if (recordId !== getRecord()?.id) return;
      supersede();
      dialog.close(); onRecord(); update();
      region("verdict")?.querySelector("h2")?.focus();
      status("Decision saved.", "success");
    } catch (error) {
      if (error.name !== "AbortError") document.getElementById("decision-error").textContent = plainError(error);
    } finally { saving = false; submit.disabled = false; }
  }

  host.addEventListener("change", (event) => {
    if (event.target.id !== "use-choice") return;
    other = event.target.value === "other";
    host.querySelector(".use-other").hidden = !other;
    const known = recordedUses(getRecord())[event.target.value === "" ? -1 : Number(event.target.value)];
    setUse(known ?? NO_USE);
    if (other) host.querySelector("#use-purpose").focus();
  });
  host.addEventListener("submit", (event) => {
    event.preventDefault();
    const fields = ["purpose", "destination"].map((name) => event.target.elements[name]);
    for (const field of fields) field.setAttribute("aria-invalid", String(!field.value.trim()));
    const empty = fields.find((field) => !field.value.trim());
    if (empty) { empty.focus(); status("Enter a purpose and a recipient.", "error"); return; }
    setUse({ purpose: fields[0].value.trim(), destination: fields[1].value.trim() });
  });
  host.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.decide) openDecision(button.dataset.decide);
    if ("movement" in button.dataset) goMovement();
    if ("create" in button.dataset) void createDescription(button);
    if ("back" in button.dataset) { result = null; update(); region("verdict").querySelector("h2").focus(); }
    if ("download" in button.dataset && result) {
      downloadText(result.roCrate.files["ro-crate-metadata.json"], `${isDemo() ? "demo-" : ""}ro-crate-metadata.json`);
      status("Download started. Nothing was sent.", "success");
    }
  });
  form.addEventListener("change", showFinal);
  form.addEventListener("submit", (event) => void saveDecision(event));
  narrow.addEventListener("change", () => update());

  return {
    render, update,
    /** Start a record with the only recorded use, a given use, or an open choice. */
    reset(preset) {
      const uses = getRecord() ? recordedUses(getRecord()) : [];
      supersede(); other = false; subjectId = null;
      use = preset ?? (uses.length === 1 ? uses[0] : NO_USE);
      if (dialog.open) dialog.close();
      render();
    },
    invalidate() { supersede(); update(); },
  };
}

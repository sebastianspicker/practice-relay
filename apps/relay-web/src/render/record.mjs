/** Evidence view: what the record holds, who appears in it, and every recorded decision. */
import { escapeHtml as e } from "../html-escape.mjs";
import { label } from "../data/workspace-record.mjs";
import { permissionState, recordedUses } from "../data/permissions.mjs";
import { formatDate } from "../ui/format.mjs";
import { listNames, mediaTypeLabel, profileLabel, roleLabel, useLabel } from "../ui/labels.mjs";
import { renderState } from "../studio/handoff-render.mjs";

function subjectNames(record, ids = []) {
  return ids.map((id) => label(record.subjects.find((subject) => subject.id === id), "Someone not listed in this record"));
}

function renderItems(record) {
  if (!record.artifacts.length) return '<p class="empty">This record has no evidence yet. Add a phrase under Movement, or add evidence outside this app.</p>';
  return `<ul class="evidence">${record.artifacts.map((artifact) => {
    const people = subjectNames(record, artifact.representedSubjectIds);
    const facts = [mediaTypeLabel(artifact.mediaType), artifact.contentUrl ? "file linked" : "no file linked", ...(artifact.sha256 ? ["checksum stored"] : [])];
    return `<li><span class="item-name">${e(label(artifact, "Evidence item"))}</span><small>${e(facts.join(", "))}</small><span class="item-people">${people.length ? `Shows ${e(listNames(people))}` : "Nobody is listed as appearing in it"}</span></li>`;
  }).join("")}</ul>`;
}

/** One row per person and use, in the state that counts. */
function renderDecisions(record) {
  const rows = recordedUses(record).flatMap((use) => record.subjects.flatMap((subject) => {
    const state = permissionState(record, subject.id, use);
    if (state === "missing") return [];
    const latest = record.policies.findLast((policy) => policy.representedSubjectId === subject.id && policy.purpose === use.purpose && policy.destination === use.destination && policy.state === state);
    return [`<tr><th scope="row">${e(label(subject, subject.id))}</th><td>${e(useLabel(use))}</td><td>${renderState(state)}</td><td>${e(formatDate(latest?.createdAt))}</td></tr>`];
  }));
  if (!rows.length) return '<p class="empty">No decisions are recorded. Record them under Handoff.</p>';
  return `<div class="table-scroll" role="region" aria-labelledby="decisions-title" tabindex="0"><table class="decisions"><thead><tr><th scope="col">Person or subject</th><th scope="col">Use</th><th scope="col">Decision</th><th scope="col">Recorded on</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function renderMembers(record) {
  return `<ul class="members">${record.members.map((member) => `<li>${e(member.label ?? member.name ?? member.userId ?? "Member")}<small>${e(roleLabel(member.role ?? "member"))}</small></li>`).join("")}</ul>`;
}

function renderVersions(record) {
  if (!record.versions.length) return '<p class="help">No version has been submitted.</p>';
  return `<ul class="versions">${record.versions.toReversed().map((version) => `<li>${e(version.name ?? version.id)}<small>${e(formatDate(version.createdAt))}</small></li>`).join("")}</ul>`;
}

/** Render the evidence view of one workspace record. */
export function renderRecord(record) {
  if (!record) return "";
  const facts = [
    ["Record id", record.id, true],
    ["Profile", profileLabel(record.profile), false],
    ["Revision", record.revision, false],
    ["Source system", record.provenance?.sourceSystem ?? "Not recorded", false],
    ["Latest snapshot", record.snapshots.at(-1)?.id ?? "None", true],
  ];
  return `<div class="evidence-layout"><div>
      <section aria-labelledby="evidence-title"><h2 id="evidence-title">Evidence</h2>${renderItems(record)}</section>
      <section aria-labelledby="decisions-title"><h2 id="decisions-title">Recorded decisions</h2>${renderDecisions(record)}</section>
    </div><aside aria-label="About this record">
      <section><h2>Members</h2>${renderMembers(record)}<p class="help">Members can open the record. Being a member is not a permission to use evidence.</p></section>
      <section><h2>Versions</h2>${renderVersions(record)}</section>
      <section><h2>Record details</h2><dl class="facts">${facts.map(([term, value, mono]) => `<div><dt>${term}</dt><dd${mono ? ' class="mono"' : ""}>${e(value)}</dd></div>`).join("")}</dl></section>
    </aside></div>`;
}

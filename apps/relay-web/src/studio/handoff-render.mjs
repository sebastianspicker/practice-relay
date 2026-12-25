/** Handoff presentation: one verdict, one next step, and the permission matrix behind it. */
import { escapeHtml as e } from "../html-escape.mjs";
import { listNames, mediaTypeLabel, purposeLabel, recipientLabel, stateLabel, useLabel } from "../ui/labels.mjs";
import { describeProblem } from "../ui/sentences.mjs";
import { icon } from "../ui/icons.mjs";

const STATE_ICONS = { granted: "check", missing: "question", denied: "close", withdrawn: "undo" };
const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;
const plural = (list, one, many) => count(list.length, one, many);
const nameOf = (subject) => subject.label ?? subject.name ?? subject.id;

/** Show a permission state as icon plus word. */
export function renderState(state) {
  return `<span class="state ${e(state)}">${icon(STATE_ICONS[state] ?? "question")}${e(stateLabel(state))}</span>`;
}

/** Render the use chooser; "other" keeps two exact text fields for uses nobody has recorded yet. */
export function renderUseChooser(uses, use, other) {
  const chosen = uses.findIndex((item) => item.purpose === use.purpose && item.destination === use.destination);
  const options = uses.map((item, index) => `<option value="${index}"${!other && index === chosen ? " selected" : ""}>${e(purposeLabel(item.purpose))} → ${e(recipientLabel(item.destination))}</option>`).join("");
  const values = (key) => [...new Set(uses.map((item) => item[key]))].map((value) => `<option value="${e(value)}"></option>`).join("");
  return `<form id="use-form" class="use">
    <label>What is this handoff for?<select id="use-choice"><option value="">Choose a purpose and recipient</option>${options}<option value="other"${other ? " selected" : ""}>Another purpose or recipient…</option></select></label>
    <div class="use-other"${other ? "" : " hidden"}>
      <label>Purpose<input name="purpose" id="use-purpose" list="known-purposes" value="${e(use.purpose)}" maxlength="500" autocomplete="off" spellcheck="false"></label>
      <label>Recipient<input name="destination" id="use-destination" list="known-recipients" value="${e(use.destination)}" maxlength="500" autocomplete="off" spellcheck="false"></label>
      <button type="submit">Check this use</button>
      <datalist id="known-purposes">${values("purpose")}</datalist><datalist id="known-recipients">${values("destination")}</datalist>
    </div>
    <p id="use-stored" class="help"${use.purpose && use.destination ? "" : " hidden"}>Stored as <code>${e(use.purpose)}</code> for <code>${e(use.destination)}</code></p>
  </form>`;
}

/** Say the verdict in words for the live region. */
export function verdictText(assessment, context) {
  if (assessment.state === "choose") return "Choose a purpose and recipient.";
  if (assessment.state === "ready") return "Ready to hand off.";
  const first = describeProblem(assessment.problems[0], context);
  return `Blocked. ${plural(assessment.problems, "problem", "problems")}. ${first.text} ${first.next}`;
}

function readyAction({ canExport, demo }) {
  return canExport
    ? `<p>Everyone represented has granted this use.</p><button class="primary" type="button" data-create>Create ${demo ? "demo " : ""}handoff description</button>`
    : "<p>Everyone represented has granted this use. A student, teaching staff member or administrator of this record can create the file.</p>";
}

/** Render the verdict band. */
export function renderVerdict(assessment, context) {
  const { state, problems } = assessment;
  if (state === "choose") {
    return `<div class="verdict-sign">${icon("question")}</div><div class="verdict-body"><h2 tabindex="-1">Choose a purpose and recipient</h2><p>Then you see whether everyone represented in the evidence has given permission.</p></div>`;
  }
  if (state === "ready" && context.serverReasons?.length) {
    return `<div class="verdict-sign">${icon("warning")}</div><div class="verdict-body"><h2 tabindex="-1">Blocked by the record service</h2><p>The permissions shown here look complete, but the record service refused this handoff:</p><ul>${context.serverReasons.map((reason) => `<li>${e(reason)}</li>`).join("")}</ul><p>Reload the record, or ask an administrator of this record.</p></div>`;
  }
  if (state === "ready") {
    return `<div class="verdict-sign">${icon("check")}</div><div class="verdict-body"><h2 tabindex="-1">Ready to hand off</h2>${readyAction(context)}</div>`;
  }
  const [first, ...rest] = problems.map((problem) => ({ problem, ...describeProblem(problem, context) }));
  const action = first.problem.kind === "missing" && context.canManage
    ? `<button class="primary" type="button" data-decide="${e(first.problem.subject.id)}">Record ${e(nameOf(first.problem.subject))}’s decision</button>` : "";
  const others = rest.length ? `<details class="more-problems"><summary>${count(rest.length, "more problem", "more problems")}</summary><ul>${rest.map(({ text, next }) => `<li>${e(text)} ${e(next)}</li>`).join("")}</ul></details>` : "";
  return `<div class="verdict-sign">${icon(STATE_ICONS[first.problem.kind] ?? "warning")}</div><div class="verdict-body"><h2 tabindex="-1">Blocked</h2><p class="verdict-reason">${e(first.text)}</p><p>${e(first.next)}</p>${action}${others}</div>`;
}

/** Name the state colour of the band; the first problem decides. */
export function verdictTone({ state, problems }) {
  if (state !== "blocked") return state;
  const { kind } = problems[0];
  return ["denied", "withdrawn", "missing"].includes(kind) ? kind : "denied";
}

function decideButton(column, context) {
  const name = nameOf(column.subject);
  if (!context.canManage || !["missing", "granted"].includes(column.state)) return "";
  const label = column.state === "missing" ? "Record decision" : "Record withdrawal";
  const target = `for ${name} (affects ${plural(column.items, "item", "items")})`;
  return `<button class="link" type="button" data-decide="${e(column.subject.id)}">${label}<span class="visually-hidden"> ${e(target)}</span></button>`;
}

function itemFacts(artifact) {
  const link = artifact.contentUrl ? "file linked" : "no file linked";
  return `${mediaTypeLabel(artifact.mediaType)}, ${link}${artifact.sha256 ? ", checksum stored" : ""}`;
}

const itemProblem = (problems, context) => problems.map((problem) => `<span class="item-problem">${icon("warning")}${e(describeProblem(problem, context).text)}</span>`).join("");

function renderTable({ rows, columns }, context) {
  const hasProblems = rows.some((row) => row.problems.length);
  const head = columns.map((column) => `<th scope="col"><span class="person">${e(nameOf(column.subject))}</span><span class="visually-hidden">, ${e(stateLabel(column.state))}</span>${decideButton(column, context)}</th>`).join("");
  const body = rows.map(({ artifact, subjectIds, problems }) => `<tr><th scope="row"><span class="item-name">${e(artifact.name ?? artifact.id)}</span><small>${e(itemFacts(artifact))}</small></th>${columns.map((column) => subjectIds.has(column.subject.id)
    ? `<td data-state="${column.state}">${renderState(column.state)}</td>`
    : '<td class="absent">Not in this item</td>').join("")}${hasProblems ? `<td class="problems">${itemProblem(problems, context)}</td>` : ""}</tr>`).join("");
  return `<div class="matrix-scroll" role="region" aria-labelledby="matrix-title" tabindex="0"><table class="matrix"><thead><tr><th scope="col">Evidence</th>${head}${hasProblems ? '<th scope="col">Item problems</th>' : ""}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderPeople({ rows, columns }, context) {
  const people = columns.map((column) => `<li data-state="${column.state}"><h4>${e(nameOf(column.subject))}</h4>${renderState(column.state)}<ul>${column.items.map((artifact) => `<li>${e(artifact.name ?? artifact.id)}</li>`).join("")}</ul>${decideButton(column, context)}</li>`);
  const broken = rows.filter((row) => row.problems.length);
  if (broken.length) people.push(`<li data-state="denied"><h4>Item problems</h4><ul>${broken.map((row) => `<li>${itemProblem(row.problems, context)}</li>`).join("")}</ul></li>`);
  return `<ul class="people-list">${people.join("")}</ul>`;
}

/** Render the evidence and permission overview as a table, or grouped by person on narrow screens. */
export function renderMatrix(assessment, context, narrow = false) {
  const { rows, columns, absent, state } = assessment;
  const summary = `${plural(rows, "evidence item", "evidence items")}, ${plural(columns, "person or subject", "people and subjects")}`;
  const title = state === "choose" ? "Evidence and the people in it" : `Permissions: ${useLabel(context.use)}`;
  const others = absent.length ? `<p class="help">Listed in this record but not in any evidence: ${e(listNames(absent.map(nameOf)))}.</p>` : "";
  const content = !rows.length ? "" : state === "choose"
    ? `<ul class="plain-items">${rows.map(({ artifact, subjectIds }) => `<li><span class="item-name">${e(artifact.name ?? artifact.id)}</span><small>${e(itemFacts(artifact))}</small><span>${e(listNames(columns.filter((column) => subjectIds.has(column.subject.id)).map((column) => nameOf(column.subject))) || "Nobody listed")}</span></li>`).join("")}</ul>`
    : narrow ? renderPeople(assessment, context) : renderTable(assessment, context);
  return `<h3 id="matrix-title">${e(title)}</h3><p class="help">${summary}. Every handoff contains all evidence in the record.</p>${content}${others}`;
}

/** Render the created file without claiming delivery. */
export function renderResult({ use, result, demo }) {
  const items = result.decision.includedArtifactIds.length;
  return `<div class="verdict-sign">${icon("file")}</div><div class="verdict-body"><h2 tabindex="-1">${demo ? "Demo file created" : "Handoff description created"}</h2>
    <p>${e(useLabel(use))}. It lists ${count(items, "evidence item", "evidence items")}${demo ? " and is not a real export" : " (RO-Crate 1.3)"}.</p>
    <p>The file does not contain the media files or the permission records. Nothing has been sent: download it and pass it on yourself.</p>
    <div class="verdict-actions"><button class="primary" type="button" data-download>Download ${demo ? "demo file" : "ro-crate-metadata.json"}</button><button type="button" data-back>Back to permissions</button></div></div>`;
}

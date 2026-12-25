/**
 * Exact-use permission evaluation for display.
 * Why: the page must explain a blocked handoff before asking the server, so this mirrors
 * packages/work-record/src/policy/export-policy.ts. The server decision stays authoritative.
 */

/** List each purpose and recipient pair that already has a recorded decision, in recorded order. */
export function recordedUses(record) {
  const uses = new Map();
  for (const { purpose, destination } of record.policies) {
    uses.set(JSON.stringify([purpose, destination]), { purpose, destination });
  }
  return [...uses.values()];
}

/** Return the effective decision; a refusal or withdrawal always outranks a grant. */
export function permissionState(record, subjectId, use) {
  const states = new Set(record.policies
    .filter((policy) => policy.representedSubjectId === subjectId
      && policy.purpose === use.purpose && policy.destination === use.destination)
    .map((policy) => policy.state));
  return ["withdrawn", "denied", "granted"].find((state) => states.has(state)) ?? "missing";
}

/** Find problems that belong to one evidence item, whatever the intended use is. */
function itemProblems(artifact, known) {
  const problems = [];
  const linked = artifact.representedSubjectIds ?? [];
  if (!linked.length) problems.push({ kind: "unlinked", artifact });
  if (linked.some((id) => !known.has(id))) problems.push({ kind: "unknown-subject", artifact });
  if (artifact.preservationRequired && (!artifact.contentUrl || !artifact.sha256)) {
    problems.push({ kind: "unpreserved", artifact });
  }
  return problems;
}

const PRIORITY = ["denied", "withdrawn", "empty", "dangling-policy", "unlinked", "unknown-subject", "unpreserved", "missing"];

/**
 * Evaluate one intended use.
 * Returns the state, the problems in the order they should be solved, and the matrix data.
 */
export function assessHandoff(record, use) {
  const known = new Map(record.subjects.map((subject) => [subject.id, subject]));
  const chosen = Boolean(use?.purpose?.trim() && use?.destination?.trim());
  const rows = record.artifacts.map((artifact) => ({
    artifact,
    subjectIds: new Set(artifact.representedSubjectIds ?? []),
    problems: itemProblems(artifact, known),
  }));
  const columns = record.subjects
    .map((subject) => ({
      subject,
      items: rows.filter((row) => row.subjectIds.has(subject.id)).map((row) => row.artifact),
      state: chosen ? permissionState(record, subject.id, use) : "missing",
    }))
    .filter((column) => column.items.length);
  const problems = rows.flatMap((row) => row.problems);
  if (!record.artifacts.length) problems.push({ kind: "empty" });
  if (record.policies.some((policy) => !known.has(policy.representedSubjectId))) problems.push({ kind: "dangling-policy" });
  if (chosen) {
    for (const { subject, state } of columns) if (state !== "granted") problems.push({ kind: state, subject });
  }
  problems.sort((left, right) => PRIORITY.indexOf(left.kind) - PRIORITY.indexOf(right.kind));
  return {
    state: !chosen ? "choose" : problems.length ? "blocked" : "ready",
    problems,
    columns,
    rows,
    absent: record.subjects.filter((subject) => !columns.some((column) => column.subject === subject)),
  };
}

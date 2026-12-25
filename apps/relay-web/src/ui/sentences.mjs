/** Plain sentences for handoff problems and for service errors, each naming what to do next. */
import { listNames, useLabel } from "./labels.mjs";

const RECORD_OWNER = "Ask the person responsible for this record";

/** Describe one problem and its next step for the current reader. */
export function describeProblem(problem, { use, staff, canManage }) {
  const item = problem.artifact?.name ?? problem.artifact?.id;
  const person = problem.subject?.label ?? problem.subject?.id;
  const askStaff = staff.length ? `Ask ${listNames(staff)} to record the decision.` : "Ask teaching staff or an administrator of this record to record the decision.";
  switch (problem.kind) {
    case "denied":
      return { text: `${person} has refused: ${useLabel(use)}.`, next: "This record cannot be handed off for this use. Recording a grant later does not change that." };
    case "withdrawn":
      return { text: `${person} has withdrawn permission: ${useLabel(use)}.`, next: "This record cannot be handed off for this use. Recording a grant later does not change that." };
    case "missing":
      return { text: `No decision is recorded from ${person}: ${useLabel(use)}.`, next: canManage ? `Record ${person}’s decision if you already have it.` : askStaff };
    case "empty":
      return { text: "This record has no evidence yet.", next: "Add a movement phrase, or add evidence outside this app." };
    case "dangling-policy":
      return { text: "A recorded permission refers to someone who is not listed in this record.", next: "Ask an administrator of this record to correct it." };
    case "unlinked":
      return { text: `${item}: nobody is listed as appearing in it, so permission cannot be checked.`, next: `${RECORD_OWNER} to say who appears in it.` };
    case "unknown-subject":
      return { text: `${item} refers to someone who is not listed in this record.`, next: "Ask an administrator of this record to correct it." };
    case "unpreserved":
      return { text: `${item}: the file link or its checksum is missing.`, next: `${RECORD_OWNER} to add the file again.` };
    default:
      return { text: "The record service reported a problem.", next: "" };
  }
}

const ERRORS = [
  [/invalid credentials/iu, "The user name or password is not correct."],
  [/rate limited|capacity exhausted|too many login/iu, "Too many attempts. Wait a few minutes and try again."],
  [/login required|valid bearer session|session required/iu, "You have been signed out. Sign in again."],
  [/record membership required/iu, "You are not a member of this record."],
  [/role denied/iu, "Your role on this record does not allow this. Teaching staff or an administrator can do it."],
  [/revision conflict/iu, "Someone else changed this record. Reload it and try again."],
  [/not found/iu, "This record no longer exists, or you cannot open it."],
  [/failed to fetch|networkerror|load failed/iu, "The record service cannot be reached. Check your connection and try again."],
];

/** Turn a service or network error into a sentence; unknown messages are passed through. */
export function plainError(error) {
  const message = String(error?.message ?? error);
  if (error?.name === "TimeoutError") return "The record service did not answer in time. Try again.";
  if (error?.status >= 500) return "The record service had a problem. Reload the record before you try again.";
  return ERRORS.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}

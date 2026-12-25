/** Immutable record-level release decisions and whole-record export gates. */
import { WorkRecordDuplicateError, WorkRecordPolicyDeniedError } from "../domain/errors.ts";
import { assertResourceId } from "../domain/validation.ts";
import type { WorkRecord } from "../domain/types.ts";
import type { UsePolicySnapshot } from "./types.ts";

/** Attaches a validated immutable record-release snapshot. */
export function attachUsePolicySnapshot(record: WorkRecord, policy: UsePolicySnapshot): WorkRecord {
  assertResourceId(policy.id, "use policy id");
  assertResourceId(policy.subjectId, "use policy subjectId");
  if (!Array.isArray(policy.purposes) || policy.purposes.length === 0 || policy.purposes.length > 32 || policy.purposes.some((purpose) => typeof purpose !== "string" || !purpose.trim() || purpose.length > 256)) {
    throw new Error("use policy purposes must contain 1 to 32 bounded strings");
  }
  if (policy.exportAllowed !== undefined && typeof policy.exportAllowed !== "boolean") {
    throw new Error("use policy exportAllowed must be boolean");
  }
  if (typeof policy.createdAt !== "string" || !policy.createdAt.trim()) {
    throw new Error("use policy createdAt must be a non-empty string");
  }
  if (record.usePolicySnapshots.some((existing) => existing.id === policy.id)) {
    throw new WorkRecordDuplicateError(`use policy id already exists: ${policy.id}`);
  }
  return { ...record, usePolicySnapshots: [...record.usePolicySnapshots, { ...policy }] };
}

/**
 * Checks that every required subject (all students, else every snapshot subject) currently allows release.
 * A current refusal from any subject blocks release, even after that subject leaves the record or changes role.
 */
export function hasExportableUsePolicy(record: WorkRecord): boolean {
  const latestBySubject = new Map<string, UsePolicySnapshot>();
  for (const policy of record.usePolicySnapshots) latestBySubject.set(policy.subjectId, policy);
  if ([...latestBySubject.values()].some((policy) => policy.exportAllowed === false)) return false;
  const exportable = (subjectId: string) => {
    const policy = latestBySubject.get(subjectId);
    return Boolean(policy && policy.purposes.length > 0 && policy.exportAllowed !== false);
  };
  const studentSubjects = [...new Set(record.members.filter((member) => member.role === "student").map((member) => member.userId))];
  const subjects = studentSubjects.length > 0 ? studentSubjects : [...latestBySubject.keys()];
  return subjects.length > 0 && subjects.every(exportable);
}

/** Throws if a record lacks an exportable whole-record release decision. */
export function assertCanExport(record: WorkRecord): void {
  if (!hasExportableUsePolicy(record)) throw new WorkRecordPolicyDeniedError("use policy required before export or share");
}

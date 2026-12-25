/** Coordinate staged media metadata with the latest authorized WorkRecord mutation. */
import { createPostgresRecordStore } from "@practice-relay/record-store";
import type { MediaBlobMeta, MediaUploadReservation } from "@practice-relay/media-store";
import type { WorkRecord } from "@practice-relay/work-record";
import type { RequestContext } from "../request-context.ts";
import { mutateRecord } from "./mutations.ts";

function takeFromMedia(takeId: string, meta: MediaBlobMeta): WorkRecord["takes"][number] {
  return { id: takeId, storageKey: meta.storageKey, contentType: meta.contentType,
    sha256: meta.sha256, byteSize: meta.byteSize, mediaPath: `media://${meta.storageKey}` };
}

function attachTake(record: WorkRecord, takeId: string, meta: MediaBlobMeta): WorkRecord {
  const replacement = takeFromMedia(takeId, meta);
  const takes = record.takes.map((take) => take.id === takeId ? { ...take, ...replacement } : take);
  if (!takes.some((take) => take.id === takeId)) takes.push(replacement);
  return { ...record, takes, takeIds: [...new Set([...record.takeIds, takeId])] };
}

/** Replacing this take would delete bytes that recorded evidence still points to. */
export class ReferencedMediaError extends Error {
  constructor(takeId: string) {
    super(`take ${takeId} is referenced as evidence; upload the new recording as another take`);
    this.name = "ReferencedMediaError";
  }
}

/** Storage key named by an evidence address, whatever its host, query, fragment, or encoding. */
function referencedKey(contentUrl: string): string | undefined {
  const match = /(?:^media:\/\/|\/media\/)([^?#]+)/u.exec(contentUrl);
  if (!match) return undefined;
  try { return decodeURIComponent(match[1]!); } catch { return match[1]; }
}

/** Whether an artifact points at the stored object, by its address or its recorded hash. */
function isEvidence(record: WorkRecord, take: WorkRecord["takes"][number]): boolean {
  if (!take.storageKey) return false;
  return record.artifacts.some((artifact) =>
    (artifact.contentUrl !== undefined && referencedKey(artifact.contentUrl) === take.storageKey) ||
    (artifact.sha256 !== undefined && artifact.sha256.toLowerCase() === take.sha256?.toLowerCase()));
}

/** The local canonical record committed, but media metadata still needs recovery. */
export class MediaAttachmentPendingError extends Error {
  constructor(readonly record: WorkRecord | undefined, options: ErrorOptions) {
    super("canonical record committed before media metadata attachment failed", options);
    this.name = "MediaAttachmentPendingError";
  }
}

/** True when the record references the object, or when that cannot be determined right now. */
async function mayReferenceMedia(ctx: RequestContext, recordId: string, storageKey: string): Promise<boolean> {
  try {
    const record = await ctx.runtime.recordStore.get(recordId);
    return record?.takes.some((take) => take.storageKey === storageKey) ?? false;
  } catch {
    return true;
  }
}

/** Commit canonical record and PostgreSQL media attachment in one short transaction. */
export async function attachStoredMedia(
  ctx: RequestContext,
  reservation: MediaUploadReservation,
  meta: MediaBlobMeta,
): Promise<{ record: WorkRecord; replacedStorageKey?: string }> {
  let replacedStorageKey: string | undefined;
  const transition = (latest: WorkRecord): WorkRecord => {
    const replaced = latest.takes.find((take) => take.id === reservation.takeId);
    if (replaced && isEvidence(latest, replaced)) throw new ReferencedMediaError(reservation.takeId);
    replacedStorageKey = replaced?.storageKey;
    return attachTake(latest, reservation.takeId, meta);
  };
  if (ctx.runtime.database && ctx.runtime.recordStore.backend === "postgres") {
    return ctx.runtime.database.transaction(async (database) => {
      const transactionStore = createPostgresRecordStore({ database, tenantId: ctx.runtime.recordStore.tenantId });
      const transactionContext: RequestContext = { ...ctx, runtime: { ...ctx.runtime, recordStore: transactionStore } };
      const record = await mutateRecord(transactionContext, reservation.recordId, transition, { mutations: ["add_take"], kind: "media-upload" });
      await ctx.runtime.mediaStore.attachUpload(reservation, { database, replacedStorageKey });
      return { record, ...(replacedStorageKey ? { replacedStorageKey } : {}) };
    });
  }
  let record: WorkRecord;
  try {
    record = await mutateRecord(ctx, reservation.recordId, transition, { mutations: ["add_take"], kind: "media-upload" });
  } catch (cause) {
    // A JSON store can fail after its journal made the mutation durable; the next read replays it.
    if (await mayReferenceMedia(ctx, reservation.recordId, meta.storageKey)) throw new MediaAttachmentPendingError(undefined, { cause });
    throw cause;
  }
  try {
    await ctx.runtime.mediaStore.attachUpload(reservation, { replacedStorageKey });
  } catch (cause) {
    throw new MediaAttachmentPendingError(record, { cause });
  }
  return { record, ...(replacedStorageKey ? { replacedStorageKey } : {}) };
}

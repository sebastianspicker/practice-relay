/** RO-Crate metadata construction and structural validation. */

import {
  RO_CRATE_CONFORMS_TO,
  RO_CRATE_CONTEXT,
  RO_CRATE_METADATA_PATH,
  WORK_RECORD_TERMS,
} from "./package-constants.ts";
import type { RoCrateMetadata, WorkRecordPackageManifest } from "./package-types.ts";

const CONSENT_ENTITY_ID = "#release-decision-summary";

/**
 * Build a RO-Crate 1.3-shaped JSON-LD graph from an work-record package manifest.
 * Same work identity: workRecordId, tracks, preferred take, consent, refs.
 * Pure: record/manifest in -> JSON out (same builder the export path uses).
 */
export function buildRoCrateMetadata(manifest: WorkRecordPackageManifest): RoCrateMetadata {
  const rootId = "./";
  const metadataId = RO_CRATE_METADATA_PATH;

  // Tracks, takes, and evidence are described, not embedded, so they are contextual entities.
  const trackEntities = manifest.tracks.map((t) => ({
    "@id": `#track-${encodeURIComponent(t.id)}`,
    "@type": "CreativeWork",
    name: t.label ?? t.id,
    "workRecord:trackType": t.type,
    "workRecord:trackId": t.id,
    ...(t.ref && { "workRecord:ref": t.ref }),
  }));

  const takeEntities = manifest.takes.map((take) => ({
    "@id": `#take-${encodeURIComponent(take.id)}`,
    "@type": "CreativeWork",
    name: take.label ?? take.id,
    "workRecord:takeId": take.id,
    ...(take.mediaPath && { "workRecord:ref": take.mediaPath }),
    ...(take.contentType && { encodingFormat: take.contentType }),
    ...(take.sha256 && { sha256: take.sha256 }),
    ...(take.byteSize !== undefined && { contentSize: String(take.byteSize) }),
  }));

  const artifactEntities = manifest.artifacts.map((artifact) => ({
    "@id": `#artifact-${encodeURIComponent(artifact.id)}`,
    "@type": "CreativeWork",
    name: artifact.name,
    "workRecord:artifactId": artifact.id,
    ...(artifact.mediaType && { encodingFormat: artifact.mediaType }),
    ...(artifact.contentUrl && { contentUrl: artifact.contentUrl }),
    ...(artifact.sha256 && { sha256: artifact.sha256 }),
  }));

  const consentEntity = {
    "@id": CONSENT_ENTITY_ID,
    "@type": "CreativeWork",
    name: "Release decision summary",
    "workRecord:allTagged": manifest.consentSummary.allTagged,
    "workRecord:purposes": [...manifest.consentSummary.purposes],
    "workRecord:exportFiltered": manifest.consentSummary.exportFiltered,
  };
  const describedEntities = [consentEntity, ...trackEntities, ...takeEntities, ...artifactEntities];
  const packageFileEntities = manifest.files
    .filter((file) => file.path !== RO_CRATE_METADATA_PATH)
    .map((file) => packageFileEntity(file));

  const rootDataset: Record<string, unknown> = {
    "@id": rootId,
    "@type": ["Dataset", "CreativeWork"],
    name: manifest.title,
    identifier: manifest.workRecordId,
    datePublished: manifest.createdAt,
    description: "Handoff package for one WorkRecord: inventory, references, and integrity hashes.",
    hasPart: packageFileEntities.map((file) => ({ "@id": file["@id"] })),
    mentions: describedEntities.map((entity) => ({ "@id": entity["@id"] })),
    // work-record package domain-profile identity on the crate root (machine-actionable).
    "workRecord:profile": manifest.profile,
    "workRecord:workRecordId": manifest.workRecordId,
    "workRecord:preferredTakeId": manifest.preferredTakeId,
    ...(manifest.revision !== undefined && { "workRecord:revision": manifest.revision }),
    "workRecord:consentSummary": { "@id": CONSENT_ENTITY_ID },
    "workRecord:trackTypes": manifest.tracks.map((t) => t.type),
    "workRecord:musicxmlRef": manifest.musicxmlRef,
    "workRecord:mveiRef": manifest.mveiRef,
  };

  const metadataDescriptor: Record<string, unknown> = {
    "@type": "CreativeWork",
    "@id": metadataId,
    conformsTo: { "@id": RO_CRATE_CONFORMS_TO },
    about: { "@id": rootId },
  };

  return {
    "@context": [RO_CRATE_CONTEXT, WORK_RECORD_TERMS],
    "@graph": [
      metadataDescriptor,
      rootDataset,
      ...packageFileEntities,
      ...describedEntities,
    ],
  };
}

/**
 * Structural RO-Crate 1.3 checks for the work-record package profile export (not a full
 * RO-Crate JSON Schema reimplementation - validates shape + work identity).
 */
export function validateRoCrateMetadata(crate: unknown): {
  ok: boolean;
  errors?: string;
} {
  if (crate === null || typeof crate !== "object" || Array.isArray(crate)) {
    return { ok: false, errors: "RO-Crate must be a JSON object" };
  }
  const c = crate as Record<string, unknown>;
  const problems: string[] = [];

  const context = Array.isArray(c["@context"]) ? c["@context"][0] : c["@context"];
  if (context !== RO_CRATE_CONTEXT) problems.push(`@context must be ${RO_CRATE_CONTEXT}`);
  problems.push(...roCrateGraphErrors(c["@graph"]));

  if (problems.length) return { ok: false, errors: problems.join("; ") };
  return { ok: true };
}

/** Validate the RO-Crate metadata descriptor identity and conformance link. */
function roCrateDescriptorErrors(descriptor: Record<string, unknown> | undefined): string[] {
  if (!descriptor) return ["missing metadata descriptor @id ro-crate-metadata.json"];
  const conformsTo = descriptor.conformsTo;
  if (conformsTo === null || typeof conformsTo !== "object" || Array.isArray(conformsTo)) {
    return [`conformsTo must be ${RO_CRATE_CONFORMS_TO}`];
  }
  return (conformsTo as Record<string, unknown>)["@id"] === RO_CRATE_CONFORMS_TO
    ? []
    : [`conformsTo must be ${RO_CRATE_CONFORMS_TO}`];
}

/** Validate the root entity's required work-record profile fields. */
function roCrateRootErrors(root: Record<string, unknown> | undefined): string[] {
  if (!root) return ['missing root Data Entity @id "./"'];
  return [typeof root["workRecord:workRecordId"] === "string" ? null : "root missing workRecord:workRecordId", typeof root["workRecord:profile"] === "string" ? null : "root missing workRecord:profile", Array.isArray(root["workRecord:trackTypes"]) ? null : "root missing workRecord:trackTypes array"].filter((error): error is string => error !== null);
}

/** Validate RO-Crate graph presence plus descriptor/root entities. */
function roCrateGraphErrors(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 2) {
    return ["@graph must be a non-empty array with descriptor + root"];
  }
  const graph = value as Record<string, unknown>[];
  const descriptor = graph.find((node) => node["@id"] === RO_CRATE_METADATA_PATH);
  const root = graph.find((node) => node["@id"] === "./");
  const consentId = (root?.["workRecord:consentSummary"] as { "@id"?: unknown } | undefined)?.["@id"];
  const consent = graph.find((node) => node["@id"] === consentId);
  return [
    ...roCrateDescriptorErrors(descriptor),
    ...roCrateRootErrors(root),
    ...(Array.isArray(consent?.["workRecord:purposes"]) ? [] : ["missing release decision summary with workRecord:purposes"]),
  ];
}

/** Describe a manifest-listed package file in the RO-Crate graph. */
function packageFileEntity(
  file: WorkRecordPackageManifest["files"][number],
): Record<string, unknown> {
  const entity: Record<string, unknown> = {
    "@id": file.path,
    "@type": "File",
    name: file.path === "manifest.json" ? "work-record package manifest" : file.path,
    "workRecord:role": file.role,
  };
  if (file.path.endsWith(".json")) entity.encodingFormat = "application/json";
  if (file.sha256) entity.sha256 = file.sha256;
  return entity;
}

/** Policy-scoped RO-Crate metadata that never serializes the complete WorkRecord. */
import { parseWorkRecord, type WorkRecord } from "@practice-relay/work-record";
import type { RoCratePackage } from "./ro-crate-record.ts";

const subjectType = {
  Person: "Person",
  Group: "Organization",
  Place: "Place",
  Other: "Thing",
} as const;

/** Use a unique absolute web address as the entity id, else a local fragment. */
function artifactEntityIds(artifacts: readonly { id: string; contentUrl?: string }[]): Map<string, string> {
  const used = new Set<string>();
  return new Map(artifacts.map(({ id, contentUrl }) => {
    if (contentUrl && /^https?:/iu.test(contentUrl) && URL.canParse(contentUrl) && !used.has(contentUrl)) {
      used.add(contentUrl);
      return [id, contentUrl];
    }
    return [id, `#artifact-${encodeURIComponent(id)}`];
  }));
}

function subjectEntityId(id: string): string {
  return `#subject-${encodeURIComponent(id)}`;
}

/**
 * Write metadata only for the explicitly approved artifacts and their subjects.
 * The complete WorkRecord, membership, actors, policies, and unrelated resources
 * are deliberately outside this representation boundary.
 */
export function writeEvidenceRoCrate13(
  record: WorkRecord,
  artifactIds: readonly string[],
): RoCratePackage {
  const canonical = parseWorkRecord(record);
  if (artifactIds.length === 0) throw new Error("evidence export requires approved artifacts");
  const requested = new Set(artifactIds);
  if (requested.size !== artifactIds.length) throw new Error("approved artifact ids must be unique");
  const artifacts = canonical.artifacts.filter((artifact) => requested.has(artifact.id));
  if (artifacts.length !== requested.size) throw new Error("approved artifact id is not present in the WorkRecord");

  const representedSubjectIds = new Set(
    artifacts.flatMap((artifact) => artifact.representedSubjectIds ?? []),
  );
  const subjects = canonical.representedSubjects.filter((subject) =>
    representedSubjectIds.has(subject.id),
  );
  const entityIds = artifactEntityIds(artifacts);
  const isDataEntity = (id: string) => !entityIds.get(id)!.startsWith("#");
  const reference = (artifact: { id: string }) => ({ "@id": entityIds.get(artifact.id)! });
  const descriptor = {
    "@id": "ro-crate-metadata.json",
    "@type": "CreativeWork",
    conformsTo: { "@id": "https://w3id.org/ro/crate/1.3" },
    about: { "@id": "./" },
  };
  const root = {
    "@id": "./",
    "@type": "Dataset",
    name: `Evidence export for ${canonical.id}`,
    identifier: canonical.id,
    description: "Metadata and references for the approved evidence. Media files are not included.",
    datePublished: new Date().toISOString(),
    // Web-addressable evidence is data; evidence without a resolvable address is only described.
    hasPart: artifacts.filter((artifact) => isDataEntity(artifact.id)).map(reference),
    mentions: artifacts.filter((artifact) => !isDataEntity(artifact.id)).map(reference),
  };
  const subjectEntities = subjects.map((subject) => ({
    "@id": subjectEntityId(subject.id),
    "@type": subjectType[subject.type],
    name: subject.label,
  }));
  const artifactEntities = artifacts.map((artifact) => ({
    "@id": entityIds.get(artifact.id)!,
    "@type": isDataEntity(artifact.id) ? "File" : "CreativeWork",
    identifier: artifact.id,
    name: artifact.name,
    ...(artifact.mediaType === undefined ? {} : { encodingFormat: artifact.mediaType }),
    ...(artifact.contentUrl === undefined ? {} : { contentUrl: artifact.contentUrl }),
    ...(artifact.sha256 === undefined ? {} : { sha256: artifact.sha256 }),
    about: (artifact.representedSubjectIds ?? []).map((id) => ({
      "@id": subjectEntityId(id),
    })),
  }));
  return {
    files: {
      "ro-crate-metadata.json": JSON.stringify(
        {
          "@context": "https://w3id.org/ro/crate/1.3/context",
          "@graph": [descriptor, root, ...subjectEntities, ...artifactEntities],
        },
        null,
        2,
      ),
    },
  };
}

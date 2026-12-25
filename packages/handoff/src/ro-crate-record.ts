/**
 * Minimal RO-Crate 1.3 read/write transport for complete WorkRecord documents.
 *
 * The domain owns WorkRecord validation. This handoff boundary owns only the
 * file layout and RO-Crate serialization required for portable transport.
 */
import { assertExportApproved, parseWorkRecord, type WorkRecord } from "@practice-relay/work-record";

/** Complete in-memory RO-Crate file map for one WorkRecord. */
export interface RoCratePackage {
  files: Record<string, string>;
}

const RO_CRATE_1_3 = "https://w3id.org/ro/crate/1.3";

/** Accept the specified object form and the plain string written by earlier alphas. */
function conformsToRoCrate13(value: unknown): boolean {
  return value === RO_CRATE_1_3 || (value as { "@id"?: unknown } | undefined)?.["@id"] === RO_CRATE_1_3;
}

/** Write a complete, release-approved WorkRecord with its RO-Crate 1.3 descriptor. */
export function writeRoCrate13(record: WorkRecord): RoCratePackage {
  const canonical = parseWorkRecord(record);
  assertExportApproved(canonical, { mode: "record-release" });
  const descriptor = {
    "@id": "ro-crate-metadata.json",
    "@type": "CreativeWork",
    conformsTo: { "@id": RO_CRATE_1_3 },
    about: { "@id": "./" },
  };
  const root = {
    "@id": "./",
    "@type": "Dataset",
    name: canonical.title,
    description: "Complete WorkRecord transport package.",
    datePublished: new Date().toISOString(),
    hasPart: [{ "@id": "work-record.json" }],
    mainEntity: { "@id": "work-record.json" },
  };
  return {
    files: {
      "work-record.json": JSON.stringify(canonical, null, 2),
      "ro-crate-metadata.json": JSON.stringify(
        {
          "@context": "https://w3id.org/ro/crate/1.3/context",
          "@graph": [descriptor, root, { "@id": "work-record.json", "@type": "File", name: "WorkRecord", encodingFormat: "application/json" }],
        },
        null,
        2,
      ),
    },
  };
}

/** Read and structurally validate the complete WorkRecord transport package. */
export function readRoCrate13(pkg: RoCratePackage): WorkRecord {
  const metadata = parseJson(pkg.files["ro-crate-metadata.json"], "ro-crate-metadata.json") as {
    "@graph"?: Array<Record<string, unknown>>;
  };
  const graph = metadata["@graph"];
  const hasDescriptor =
    Array.isArray(graph) &&
    graph.some(
      (node) =>
        node["@id"] === "ro-crate-metadata.json" &&
        conformsToRoCrate13(node.conformsTo),
    );
  const hasRoot =
    Array.isArray(graph) &&
    graph.some(
      (node) =>
        node["@id"] === "./" &&
        (node.mainEntity as { "@id"?: unknown } | undefined)?.["@id"] ===
          "work-record.json",
    );
  if (!hasDescriptor || !hasRoot) {
    throw new Error("RO-Crate 1.3 metadata descriptor is missing");
  }
  return parseWorkRecord(parseJson(pkg.files["work-record.json"], "work-record.json"));
}

function parseJson(value: string | undefined, path: string): unknown {
  if (typeof value !== "string") throw new Error(`${path} is missing`);
  try {
    return JSON.parse(value);
  } catch {
    throw new Error(`${path} is not valid JSON`);
  }
}

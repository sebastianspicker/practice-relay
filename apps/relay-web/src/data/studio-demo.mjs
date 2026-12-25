/** Explicit fictional studio example; never used as fallback for a failed live request. */
import { assessHandoff } from "./permissions.mjs";

/** Invented Motif phrase for the demo record. */
export const studioMotif = {
  schemaVersion: "0.2.0", profile: "mvei-motif", id: "weight-study", title: "Weight & counterweight", completeness: "partial",
  items: ["walk", "turn", "stillness", "balance"].map((symbol, order) => ({ id: `movement-${order + 1}`, symbol, order, timeAnchor: { tMs: [0, 4200, 7600, 11200][order] } })),
};

/** Synthetic project matching the approved studio composition. */
export const studioRecord = {
  id: "synthetic-weight-study", title: "Weight & counterweight", profile: "Performing arts", revision: 1,
  members: [{ userId: "studio-faculty", label: "Alex Morgan", role: "faculty" }],
  representedSubjects: [{ id: "performer-01", label: "Performer 01", type: "Person" }, { id: "performer-02", label: "Performer 02", type: "Person" }],
  tracks: [{ id: "motif", type: "movement_notation", label: "Weight study", ref: "weight-study.motif.json" }],
  artifacts: [...[{ id: "rehearsal", name: "rehearsal-take-03.mp4", mediaType: "video/mp4" }, { id: "motif", name: "weight-study.motif.json", mediaType: "application/json" }].map(artifact => ({ ...artifact, representedSubjectIds: ["performer-01", "performer-02"], contentUrl: `https://example.invalid/synthetic/${artifact.name}`, sha256: "0".repeat(64) })), { id: "solo-notes", name: "solo-notes.md", mediaType: "text/markdown", representedSubjectIds: ["performer-01"], contentUrl: "https://example.invalid/synthetic/solo-notes.md", sha256: "1".repeat(64) }],
  usePolicies: [["performer-01", "archive", "City dance archive"], ["performer-01", "formative_feedback", "studio-review"], ["performer-02", "formative_feedback", "studio-review"]]
    .map(([representedSubjectId, purpose, destination]) => ({ id: `permission-${representedSubjectId}-${purpose}`, representedSubjectId, purpose, destination, state: "granted", createdAt: "2026-09-09T09:00:00Z" })),
  snapshots: [], versions: [{ id: "rehearsal-03", name: "Duet study / Rehearsal 03", createdAt: "2026-09-09T09:00:00Z" }],
  takes: [], comments: [], provenance: { createdAt: "2026-09-09T09:00:00Z", sourceSystem: "synthetic studio example" },
};

/** The use the demo opens with: one decision is still missing, so the reader can record it. */
export const studioUse = Object.freeze({ purpose: "archive", destination: "City dance archive" });

/** Produce a clearly labeled simulation, not an authoritative policy decision or RO-Crate. */
export function simulateEvidenceExport(record, { purpose, destination }) {
  const { state, problems } = assessHandoff(record, { purpose, destination });
  const allowed = state === "ready";
  const content = { simulation: true, purpose, destination, artifacts: record.artifacts };
  return {
    simulated: true,
    decision: { allowed, reasons: allowed ? [] : problems.map((problem) => problem.kind), includedArtifactIds: allowed ? record.artifacts.map((artifact) => artifact.id) : [] },
    roCrate: { files: { "ro-crate-metadata.json": JSON.stringify(content, null, 2) } },
  };
}

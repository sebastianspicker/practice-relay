/** Profile URI must match work-record-package.schema.json const (Q14). */
export const WORK_RECORD_PACKAGE_PROFILE_URI =
  "urn:practice-relay:profile:work-record-package:0.4";

/** Canonical RO-Crate 1.3 context / conformsTo URIs. */
export const RO_CRATE_CONTEXT = "https://w3id.org/ro/crate/1.3/context";
/** Prefix definition for the package terms, so every `workRecord:*` property is a valid IRI. */
export const WORK_RECORD_TERMS = { workRecord: "urn:practice-relay:terms:work-record#" };
export const RO_CRATE_CONFORMS_TO = "https://w3id.org/ro/crate/1.3";
export const RO_CRATE_METADATA_PATH = "ro-crate-metadata.json";

/**
 * Readable names for stored values.
 * Why: people should not have to read identifiers. Unknown values are shown as stored, never guessed.
 */

const PURPOSES = {
  formative_feedback: "Feedback on work in progress",
  assessment: "Assessment",
  course_assessment: "Course assessment",
  "course-assessment": "Course assessment (stored as course-assessment)",
  archive: "Archiving",
  deposit: "Repository deposit",
  repository: "Reuse from a repository",
};
const RECIPIENTS = {
  "studio-review": "Studio review",
  lms: "Learning platform",
  archive: "Archive",
  "urn:local": "This computer only",
};
const ROLES = { faculty: "Teaching staff", student: "Student", admin: "Administrator", guest: "Guest", member: "Member" };
const STATES = { granted: "Granted", denied: "Denied", withdrawn: "Withdrawn", missing: "Missing" };
const PROFILES = [
  [/^urn:work-record:profile:core:/u, "General"],
  [/^urn:work-record:profile:design-studio:/u, "Design studio"],
  [/^urn:work-record:profile:field-study:/u, "Field study"],
];
const MEDIA_TYPES = [
  [/musicxml/u, "Score (MusicXML)"],
  [/^video\/mp4$/u, "Video (MP4)"],
  [/^video\//u, "Video"],
  [/^audio\/(?:x-)?wav$/u, "Audio (WAV)"],
  [/^audio\//u, "Audio"],
  [/^text\/markdown$/u, "Text (Markdown)"],
  [/^text\/csv$/u, "Table (CSV)"],
  [/^application\/pdf$/u, "PDF"],
  [/json$/u, "Data file (JSON)"],
  [/^image\//u, "Image"],
];

/** Look up an own key so stored values such as "constructor" stay plain text. */
const named = (table, value) => Object.hasOwn(table, value) ? table[value] : String(value);
const matched = (table, value) => table.find(([pattern]) => pattern.test(value))?.[1];

/** Name a stored purpose. */
export const purposeLabel = (value) => named(PURPOSES, value);
/** Name a stored recipient. */
export const recipientLabel = (value) => named(RECIPIENTS, value);
/** Name a membership role. */
export const roleLabel = (value) => named(ROLES, value);
/** Name a permission state. */
export const stateLabel = (value) => named(STATES, value);
/** Name a record profile. */
export const profileLabel = (value) => matched(PROFILES, String(value)) ?? String(value);
/** Name a media type. */
export const mediaTypeLabel = (value) => value ? matched(MEDIA_TYPES, String(value).toLowerCase()) ?? String(value) : "Type not recorded";
/** Name one intended use in a sentence, such as "Archiving for Archive". */
export const useLabel = (use) => `${purposeLabel(use.purpose)} for ${recipientLabel(use.destination)}`;

/** List names as "A, B and C". */
export function listNames(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

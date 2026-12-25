/** Browser vocabulary entrypoint with no schema or corpus dependencies. */
export { MOTIF_SYMBOL_IDS } from "../vocabulary/motif-vocabulary.mjs";

/** Name a vocabulary symbol for people, such as "Arm gesture" for gesture_arm. */
export function symbolLabel(id) {
  const [first, ...rest] = String(id).split("_");
  const words = first === "gesture" || first === "effort" ? [...rest, first]
    : id === "phrase_begin" ? ["phrase start"]
      : id === "phrase_end" ? ["phrase end"] : [first, ...rest];
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Simplified, read-only Laban staff of a Motif phrase, with every known loss listed. */
import { parseMovementDocument } from "./parser.mjs";
import { motifToLabanSubset } from "./transforms.mjs";
import { symbolLabel } from "./vocabulary.mjs";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const e = (value) => String(value).replace(/[&<>"']/gu, (character) => ESCAPES[character]);
const words = (value) => String(value).replaceAll("_", " ");

const MAX_LABAN_RENDER_CELLS = 10_000;
const MAX_LABAN_RENDER_SYMBOLS = 10_000;

function symbolsByCell(symbols) {
  const result = new Map();
  for (const symbol of symbols) {
    let measures = result.get(symbol.column);
    if (!measures) {
      measures = new Map();
      result.set(symbol.column, measures);
    }
    const cell = measures.get(symbol.measureId) ?? [];
    cell.push(symbol);
    measures.set(symbol.measureId, cell);
  }
  return result;
}

/** Render a laban-subset document as a table: one row per staff column, one column per measure. */
export function renderLabanSubsetStaffHtml(doc) {
  doc = parseMovementDocument(doc);
  const columns =
    doc.staff?.columns?.length > 0
      ? doc.staff.columns
      : [...new Set(doc.symbols.map((s) => s.column))];
  const measures = [...doc.measures].sort((a, b) => a.index - b.index);
  if (new Set(columns).size !== columns.length) {
    throw new Error("Laban staff columns must not contain duplicates");
  }
  if (new Set(measures.map((measure) => measure.id)).size !== measures.length) {
    throw new Error("Laban staff measures must not contain duplicate IDs");
  }
  if (Math.max(1, columns.length) * measures.length > MAX_LABAN_RENDER_CELLS) {
    throw new Error(`Laban staff exceeds the ${MAX_LABAN_RENDER_CELLS} cell render limit`);
  }
  if (doc.symbols.length > MAX_LABAN_RENDER_SYMBOLS) {
    throw new Error(`Laban staff exceeds the ${MAX_LABAN_RENDER_SYMBOLS} symbol render limit`);
  }
  const declaredColumns = new Set(columns);
  const declaredMeasures = new Set(measures.map((measure) => measure.id));
  const offGrid = doc.symbols.filter((symbol) => !declaredColumns.has(symbol.column) || !declaredMeasures.has(symbol.measureId));
  if (offGrid.length > 0) {
    throw new Error(`Laban staff symbols lie outside the declared columns or measures: ${offGrid.map((symbol) => symbol.id).join(", ")}`);
  }
  const indexedSymbols = symbolsByCell(doc.symbols);
  const head = measures.map((measure) => `<th scope="col">${e(measure.id)}</th>`).join("");
  const rows = columns.map((column) => `<tr><th scope="row">${e(words(column))}</th>${measures.map((measure) => {
    const symbols = indexedSymbols.get(column)?.get(measure.id) ?? [];
    return `<td>${symbols.map((symbol) => `<span data-symbol-id="${e(symbol.id)}">${e(symbol.motifSymbol ? symbolLabel(symbol.motifSymbol) : words(symbol.kind))}</span>`).join("")}</td>`;
  }).join("")}</tr>`).join("");
  return `<div class="staff-scroll" role="region" aria-label="Laban teaching view" tabindex="0"><table class="laban-subset-staff" data-profile="mvei-laban-subset"><thead><tr><th scope="col">Staff column</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Render the teaching view of a Motif document; a render limit must never break the editor. */
export function renderTeachingView(document) {
  const projection = motifToLabanSubset(document);
  let staff;
  try {
    // JSON normalization removes optional undefined fields before schema validation.
    staff = renderLabanSubsetStaffHtml(JSON.parse(JSON.stringify(projection)));
  } catch (error) {
    staff = `<p>The teaching view is not available: ${e(error.message)}</p>`;
  }
  const warnings = projection.migrationProvenance.warnings.map((warning) => `<li>${e(warning)}</li>`).join("");
  return `<p class="help">Simplified and read-only. This is not full Labanotation; the Motif phrase stays the document you edit.</p>${staff}<details class="help"><summary>What this view leaves out</summary><ul>${warnings}</ul></details>`;
}

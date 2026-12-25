/** Record list; the API returns title and revision only, so the list claims nothing about readiness. */
import { escapeHtml as e } from "../html-escape.mjs";

/** Render list items, or one sentence that explains why there are none. */
export function renderRecordIndexHtml(records, filterText = "", phase = "ready") {
  const query = String(filterText).trim();
  const visible = records.filter((record) => String(record.title ?? "").toLowerCase().includes(query.toLowerCase()));
  if (!visible.length && phase !== "ready") return `<li class="empty">${phase === "loading" ? "Loading records…" : "The records could not be loaded. Press Reload to try again."}</li>`;
  if (!visible.length) return `<li class="empty">${query ? `No records match “${e(query)}”.` : "You are not a member of any record yet."}</li>`;
  return visible.map((record) => `<li><button type="button" data-record="${e(record.id)}"><span>${e(record.title ?? "Untitled record")}</span><small>Revision ${e(record.revision ?? 0)}</small></button></li>`).join("");
}

/** Local and authenticated record-owned media previews without credential-bearing URLs. */
import { escapeHtml } from "../html-escape.mjs";
import { plainError } from "../ui/sentences.mjs";

/** Mount a preview; revoke private object URLs and discard late responses on teardown. */
export function mountReferenceMedia(host, { record, demo, request, onStatus }) {
  let objectUrl;
  let active = true;
  const take = record?.takes?.find(item => item.id === record.preferred) ?? record?.takes?.find(item => item.contentType?.startsWith("video/"));
  host.innerHTML = `<div class="media-frame"><div class="media-empty"><h2>Reference video</h2><p>Open a video from this device to watch it beside the phrase.</p></div></div>
    <div class="media-tools"><label class="file-button">Open a video<input type="file" accept="video/*" data-video-file></label>${take?.storageKey && !demo ? `<button type="button" data-owned-video>Load ${escapeHtml(take.label ?? "the record video")}</button>` : ""}</div>
    <p class="help">The video stays on this device. It is not added to the evidence.</p><p class="help" data-media-status role="status"></p>`;
  const frame = host.querySelector(".media-frame");
  const status = host.querySelector("[data-media-status]");
  const showBlob = blob => {
    if (!active) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    const url = URL.createObjectURL(blob);
    const parsed = new URL(url, host.ownerDocument.location.href);
    if (parsed.protocol !== "blob:") { URL.revokeObjectURL(url); return; }
    objectUrl = parsed.href;
    const video = host.ownerDocument.createElement("video");
    video.controls = true;
    video.preload = "metadata";
    video.setAttribute("aria-label", "Reference rehearsal video");
    video.src = objectUrl;
    video.addEventListener("error", () => { status.textContent = "This video cannot be played here."; });
    frame.replaceChildren(video);
  };
  host.querySelector("[data-video-file]").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) { status.textContent = "Choose a video file."; return; }
    showBlob(file);
    status.textContent = `${file.name} opened.`;
  });
  host.querySelector("[data-owned-video]")?.addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    status.textContent = "Loading the video…";
    try {
      const blob = await request(`/media/${encodeURIComponent(take.storageKey)}`, { responseType: "blob", timeoutMs: 60_000 });
      if (active) { showBlob(blob); status.textContent = "Video loaded."; }
    } catch (error) { if (active) { status.textContent = plainError(error); onStatus(plainError(error), "error"); } }
    finally { if (active) button.disabled = false; }
  });
  return {
    seek(item) {
      const video = frame.querySelector("video");
      const seconds = item?.timeAnchor?.tMs / 1000;
      if (video && Number.isFinite(seconds) && seconds >= 0 && Number.isFinite(video.duration)) video.currentTime = Math.min(seconds, video.duration);
    },
    destroy() { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); frame.querySelector("video")?.pause(); },
  };
}

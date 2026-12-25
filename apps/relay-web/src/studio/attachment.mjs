/** Explicit subject selection and resumable attachment of immutable movement evidence. */
import { attachMovement } from "../data/studio-operations.mjs";
import { plainError } from "../ui/sentences.mjs";

/** Bind the attachment dialog without granting permissions on behalf of participants. */
export function bindAttachment({ controller, getEditor, isValid, status, onComplete }) {
  const dialog = document.getElementById("attach-dialog");
  const form = document.getElementById("attach-form");
  const errorBox = document.getElementById("attach-error");
  let busy = false;
  let selectedId;
  const open = () => {
    const record = controller.state.selected;
    if (!record || !getEditor() || !isValid()) return;
    selectedId = record.id;
    errorBox.textContent = "";
    form.elements.filename.value = `${getEditor().getDocument().id ?? "movement"}.motif.json`;
    const choices = record.subjects.map(subject => {
      const label = document.createElement("label");
      label.className = "choice";
      const input = document.createElement("input");
      input.type = "checkbox"; input.name = "subject"; input.value = subject.id;
      label.append(input, document.createTextNode(subject.label ?? subject.name ?? subject.id));
      return label;
    });
    document.getElementById("attach-subjects").replaceChildren(...choices);
    form.querySelector('[type="submit"]').disabled = !choices.length;
    if (!choices.length) errorBox.textContent = "This record lists no people or subjects. Add them outside this app first.";
    dialog.showModal();
  };
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy || !isValid() || selectedId !== controller.state.selected?.id) return;
    const data = new FormData(form);
    const subjectIds = data.getAll("subject");
    if (!subjectIds.length) { errorBox.textContent = "Select at least one person or subject."; return; }
    const recordId = selectedId;
    const document = getEditor().getDocument();
    busy = true; errorBox.textContent = "";
    form.querySelector('[type="submit"]').disabled = true;
    status("Saving the phrase…");
    try {
      if (controller.state.demo) {
        const record = controller.state.selected;
        record.artifacts.push({ id: `demo-${crypto.randomUUID()}`, name: String(data.get("filename")), mediaType: "application/json", representedSubjectIds: subjectIds, contentUrl: "https://example.invalid/simulated-movement", simulation: true });
      } else await attachMovement(controller, { document, subjectIds, filename: String(data.get("filename")) });
      if (controller.state.selected?.id !== recordId) return;
      const watching = dialog.open;
      dialog.close();
      onComplete(document, watching);
      status(controller.state.demo ? "Phrase added in this demo. Nothing was uploaded." : "Phrase added to the evidence.", "success");
    } catch (error) {
      if (controller.state.selected?.id === recordId && error.name !== "AbortError") {
        const partly = !error.conflict && ["artifact", "track"].includes(error.pending?.stage);
        errorBox.textContent = `${plainError(error)}${partly ? " The phrase was only partly saved. Press “Add phrase to evidence” again without editing it." : ""}`;
        status("The phrase was not added.", "error");
      }
    } finally { busy = false; form.querySelector('[type="submit"]').disabled = false; }
  });
  return { open };
}

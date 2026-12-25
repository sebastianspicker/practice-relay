/**
 * Inline SVG icons.
 * Why: one small stroke set covers every state without a third-party icon kit.
 */

/** Path fragments, drawn with currentColor. */
const icons = Object.freeze({
  check: '<path d="m5 12 4 4L19 6"/>',
  warning: '<path d="M10.3 3.6 2.5 18a2 2 0 0 0 1.8 3h15.4a2 2 0 0 0 1.8-3L13.7 3.6a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  question: '<path d="M8.6 8.8a3.5 3.5 0 1 1 5 3.1c-1 .5-1.6 1.2-1.6 2.3M12 18h.01"/>',
  undo: '<path d="M9 7 4 12l5 5M4.5 12H15a5 5 0 0 1 0 10" transform="translate(0 -2)"/>',
  file: '<path d="M6 2h8l4 4v16H6zM14 2v5h4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
});

/** Render a named icon as an accessible-hidden SVG element. */
export function icon(name, className = "icon") {
  const fragment = Object.getOwnPropertyDescriptor(icons, name)?.value ?? icons.file;
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${fragment}</svg>`;
}

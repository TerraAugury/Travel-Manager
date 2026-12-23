const returnFocus = new Map();
const opened = new Map();
const contentWhenOpened = new Map(); // open overlay -> what its form contained

function formContent(id) {
  return JSON.stringify([...document.getElementById(id).querySelectorAll("form input:not([type=checkbox]), form input:checked, form select")].map((field) => field.value));
}

export function topOverlayId() {
  return [...contentWhenOpened.keys()].at(-1);
}

export function hasUnsavedInput(id) {
  return contentWhenOpened.get(id) !== formContent(id);
}

// Changes each time the overlay is opened: tells a late reply that its form shows something else now.
export function openingOf(id) {
  return opened.get(id) || 0;
}

// Moves the focus out of a dialog before it is hidden, back to where it was if possible.
export function releaseFocus(root, previous) {
  if (!(document.activeElement instanceof HTMLElement) || !root.contains(document.activeElement)) return;
  if (previous instanceof HTMLElement && document.contains(previous) && !root.contains(previous)) previous.focus();
  else {
    if (!document.body.hasAttribute("tabindex")) document.body.setAttribute("tabindex", "-1");
    document.body.focus();
  }
  if (document.activeElement instanceof HTMLElement && root.contains(document.activeElement)) document.activeElement.blur();
}

export function openOverlay(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  if (document.activeElement instanceof HTMLElement) returnFocus.set(id, document.activeElement);
  opened.set(id, openingOf(id) + 1);
  contentWhenOpened.set(id, formContent(id));
  overlay.classList.remove("hidden");
  overlay.setAttribute("aria-hidden", "false");
  overlay.inert = false;
  // With touch, focusing a field would open the keyboard over the form.
  const typing = window.matchMedia?.("(pointer: fine)").matches;
  overlay.querySelector(typing ? "input:not(:disabled), select:not(:disabled)" : "[role=dialog]")?.focus();
  document.body.style.overflow = "hidden";
}

export function closeOverlay(id) {
  const overlay = document.getElementById(id);
  if (!overlay) return;
  releaseFocus(overlay, returnFocus.get(id));
  overlay.classList.add("hidden");
  overlay.setAttribute("aria-hidden", "true");
  overlay.inert = true;
  returnFocus.delete(id);
  contentWhenOpened.delete(id);
  document.body.style.overflow = "";
}

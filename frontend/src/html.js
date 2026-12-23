export function esc(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function ensureDatalist(id) {
  const existing = document.getElementById(id);
  if (existing) return existing;
  const list = Object.assign(document.createElement("datalist"), { id });
  document.body.appendChild(list);
  return list;
}

// The element an event happened on, also when its target is a text node.
export function eventElement(event) {
  const path = typeof event?.composedPath === "function" ? event.composedPath() : [];
  for (const node of path) if (node instanceof Element) return node;
  const target = event?.target;
  if (target instanceof Element) return target;
  return target?.parentElement instanceof Element ? target.parentElement : null;
}

export function setFields(fields) {
  for (const [id, value] of Object.entries(fields)) {
    const element = document.getElementById(id);
    if (element) element.value = value;
  }
}

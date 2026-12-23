import test from "node:test";
import assert from "node:assert/strict";
import { clearSessionBackupHint, hasSessionBackupHint, setLoginStatusMessage, setSessionBackupHint } from "../src/authSessionHint.js";

function mockLocalStorage() {
  const store = new Map();
  return {
    getItem(key) { return store.has(key) ? store.get(key) : null; },
    setItem(key, value) { store.set(key, String(value)); },
    removeItem(key) { store.delete(key); }
  };
}

function mockMessageElement() {
  return {
    textContent: "",
    hidden: true,
    classList: {
      toggle(name, force) {
        if (name === "hidden") this.owner.hidden = Boolean(force);
      }
    }
  };
}

test("session backup hint can be set and cleared", () => {
  const prevWindow = globalThis.window;
  globalThis.window = { localStorage: mockLocalStorage() };
  try {
    assert.equal(hasSessionBackupHint(), false);
    setSessionBackupHint("user-1");
    assert.equal(hasSessionBackupHint(), true);
    clearSessionBackupHint();
    assert.equal(hasSessionBackupHint(), false);
  } finally {
    globalThis.window = prevWindow;
  }
});

test("setLoginStatusMessage updates text and hidden state", () => {
  const prevDocument = globalThis.document;
  const el = mockMessageElement();
  el.classList.owner = el;
  globalThis.document = { getElementById(id) { return id === "login-status-msg" ? el : null; } };
  try {
    setLoginStatusMessage("Session expired, please log in again");
    assert.equal(el.textContent, "Session expired, please log in again");
    assert.equal(el.hidden, false);
    setLoginStatusMessage("");
    assert.equal(el.textContent, "");
    assert.equal(el.hidden, true);
  } finally {
    globalThis.document = prevDocument;
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const staticCsp = read("_headers").match(/Content-Security-Policy: (.+)/)[1];

async function requestHome(headers) {
  const file = new URL("../functions/index.js", import.meta.url);
  assert.ok(existsSync(file), "functions/index.js should handle /");
  const { onRequest } = await import(file);
  return onRequest({ next: async () => new Response("<html></html>", { headers }) });
}

test("static files carry no fixed nonce", () => {
  assert.doesNotMatch(staticCsp, /nonce-/);
  assert.doesNotMatch(read("index.html"), /nonce=/);
});

test("home page requests are routed to the nonce function", () => {
  assert.ok(JSON.parse(read("_routes.json")).include.includes("/"));
});

test("home page gets a fresh nonce in script-src and keeps the rest of the policy", async () => {
  const headers = { "Content-Security-Policy": staticCsp, "X-Frame-Options": "DENY" };
  const [first, second] = [await requestHome(headers), await requestHome(headers)];
  const csp = first.headers.get("content-security-policy");
  const nonce = csp.match(/script-src [^;]*'nonce-([^']+)'/)?.[1];

  assert.ok(nonce?.length >= 22, "nonce should hold at least 128 bits");
  assert.equal(csp.replace(` 'nonce-${nonce}'`, ""), staticCsp);
  assert.notEqual(csp, second.headers.get("content-security-policy"));
  assert.equal(first.headers.get("x-frame-options"), "DENY");
  assert.equal(await first.text(), "<html></html>");
});

test("home page response without a policy passes through unchanged", async () => {
  const response = await requestHome({});
  assert.equal(response.headers.get("content-security-policy"), null);
});

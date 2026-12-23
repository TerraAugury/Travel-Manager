// Adds a per-request nonce to the CSP from `_headers`. Our own scripts are covered by
// 'self'; Cloudflare copies the nonce onto the inline bot-detection script it injects.
export async function onRequest(context) {
  const response = await context.next();
  const csp = response.headers.get("content-security-policy");
  if (!csp) return response;

  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const withNonce = new Response(response.body, response);
  withNonce.headers.set("content-security-policy", csp.replace("script-src ", `script-src 'nonce-${nonce}' `));
  return withNonce;
}

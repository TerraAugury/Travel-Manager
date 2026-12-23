// The Worker has no address of its own: `API` in wrangler.toml leads to it.
export const onRequest = ({ request, env }) => env.API.fetch(request);

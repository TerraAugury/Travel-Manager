export function registerHealthRoutes(app, deps) {
  const { db } = deps;

  // The website only passes on /api, so the checks answer there as well.
  for (const base of ["", "/api"]) {
    app.get(`${base}/health`, (c) =>
      c.json({ status: "ok", service: "travel-manager-backend" })
    );

    app.get(`${base}/health/db`, async (c) => {
      try {
        const connected = await db.check();
        return c.json({
          status: connected ? "ok" : "degraded",
          database: connected ? "connected" : "unavailable"
        });
      } catch {
        return c.json({ status: "degraded", database: "unavailable" }, 503);
      }
    });
  }
}

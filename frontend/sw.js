const CACHE = "tm-c072e746f272";
const STATIC = [
  "/apple-touch-icon.png",
  "/boot.css",
  "/calendar.css",
  "/days.css",
  "/icons/airplane.svg",
  "/icons/icon-512.png",
  "/icons/train.svg",
  "/",
  "/layout.css",
  "/manifest.json",
  "/map.css",
  "/overlays.css",
  "/src/adminUsers.js",
  "/src/adminUsersView.js",
  "/src/api.js",
  "/src/authSessionHint.js",
  "/src/bootstrap.js",
  "/src/bootstrapActions.js",
  "/src/config.js",
  "/src/confirmDialog.js",
  "/src/connection.js",
  "/src/countries.js",
  "/src/dateDefaults.js",
  "/src/flight.js",
  "/src/flightAirportAutocomplete.js",
  "/src/flightCards.js",
  "/src/flightFallbackState.js",
  "/src/flightLookup.js",
  "/src/formDialogs.js",
  "/src/forms.js",
  "/src/hotelNameAutocomplete.js",
  "/src/html.js",
  "/src/insights.js",
  "/src/insightsModules/airportCoords.js",
  "/src/insightsModules/airportCountries.js",
  "/src/insightsModules/countryFlags.js",
  "/src/insightsModules/daycountCalendar.js",
  "/src/insightsModules/daycountData.js",
  "/src/insightsModules/daycountList.js",
  "/src/insightsModules/daycountScreen.js",
  "/src/insightsModules/flightUtils.js",
  "/src/insightsModules/mapBadgeLayout.js",
  "/src/insightsModules/mapControls.js",
  "/src/insightsModules/mapGeo.js",
  "/src/insightsModules/mapPlaces.js",
  "/src/insightsModules/mapPopups.js",
  "/src/insightsModules/mapRender.js",
  "/src/insightsModules/mapScreen.js",
  "/src/insightsModules/todayFlightCard.js",
  "/src/insightsModules/todayLiveCache.js",
  "/src/insightsModules/todayRefreshCountdown.js",
  "/src/insightsModules/todayScreen.js",
  "/src/insightsModules/todayTrains.js",
  "/src/insightsModules/tripStats.js",
  "/src/insightsModules/upcomingScreen.js",
  "/src/insightsModules/yearButtons.js",
  "/src/legacyImportFeedback.js",
  "/src/legacyTransferActions.js",
  "/src/legs.js",
  "/src/lookupQuota.js",
  "/src/main.js",
  "/src/mainBindings.js",
  "/src/mergeTrip.js",
  "/src/offlineCache.js",
  "/src/offlineCacheMaintenance.js",
  "/src/offlineRefresh.js",
  "/src/offlineUi.js",
  "/src/overlay.js",
  "/src/passWords.js",
  "/src/passengerPicker.js",
  "/src/passes.js",
  "/src/people.js",
  "/src/recordActions.js",
  "/src/render.js",
  "/src/request.js",
  "/src/rows.js",
  "/src/saves.js",
  "/src/session.js",
  "/src/sessionRefresh.js",
  "/src/sessionWakeRefresh.js",
  "/src/shareOverlay.js",
  "/src/state.js",
  "/src/stationField.js",
  "/src/storage.js",
  "/src/train.js",
  "/src/trainApi.js",
  "/src/trainConnection.js",
  "/src/trainDialog.js",
  "/src/trainForm.js",
  "/src/trainJourney.js",
  "/src/trainSearch.js",
  "/src/tripEventTiles.js",
  "/src/tripFilter.js",
  "/src/tripHeader.js",
  "/src/tripNights.js",
  "/src/tripShareSummary.js",
  "/src/tripSide.js",
  "/src/ui.js",
  "/styles.css",
  "/sw-register.js",
  "/tokens.css",
  "/trains.css",
  "/tripSide.css",
  "/tripTiles.css",
  "/upcomingToday.css",
  "/vendor/leaflet.css",
  "/vendor/leaflet.js"
];

self.addEventListener("install", (e) => {
  // Ask the server about every file: the browser may keep a file of the last version for hours.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC.map((path) => new Request(path, { cache: "no-cache" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    clients.forEach((client) => client.postMessage({ type: "tm-offline-cache-refresh" }));
  })());
});

self.addEventListener("fetch", (e) => {
  const { method } = e.request;
  const url = new URL(e.request.url);
  const { pathname, protocol, origin } = url;
  if (
    method !== "GET" ||
    (protocol !== "http:" && protocol !== "https:") ||
    origin !== self.location.origin ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/health")
  ) {
    return;
  }
  e.respondWith(
    caches.match(e.request).then((cached) => {
      if (cached) return cached;
      return fetch(e.request).then((res) => {
        if (res.ok) {
          const contentType = String(res.headers.get("content-type") || "").toLowerCase();
          const badJsFallback = pathname.endsWith(".js") && contentType.includes("text/html");
          const clone = res.clone();
          if (!badJsFallback) {
            caches.open(CACHE).then((c) => c.put(e.request, clone)).catch(() => {});
          }
        }
        return res;
      });
    })
  );
});

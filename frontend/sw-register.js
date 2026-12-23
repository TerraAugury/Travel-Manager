if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
}
if (typeof window !== "undefined" && typeof document !== "undefined") {
  Promise.all([import("./src/sessionWakeRefresh.js"), import("./src/offlineCacheMaintenance.js")])
    .then(([wake, offline]) => {
      const { bindWakeRefreshPing, createWakeRefreshPing } = wake;
      bindWakeRefreshPing(createWakeRefreshPing());
      offline.bindOfflineCacheMaintenance({ serviceWorker: navigator.serviceWorker, doc: document });
    })
    .catch(() => {});
}

// Export JSON and Import JSON, for Admins.
import { confirmLegacyImport } from "./legacyImportFeedback.js";

export function createLegacyTransferActions(deps) {
  const { api, getState, runtime, requireOnline, formatLegacyImportError, formatLegacyImportSuccess, importLegacyFromFile, clearEventEditors, fullRefresh, renderApp } = deps;
  return {
    onExport: async () => {
      if (!requireOnline(runtime.isOffline)) return;
      const payload = await api.exportLegacyTrips(getState().token);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement("a"), { href: url, download: "trips-legacy-export.json" });
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },
    onImport: async (event) => {
      if (!requireOnline(runtime.isOffline)) return;
      const file = event.target.files?.[0];
      try {
        const summary = await importLegacyFromFile(file, getState().token, api.importLegacyTrips, (payload) => confirmLegacyImport(getState().trips, payload));
        if (!summary) return;
        clearEventEditors();
        await fullRefresh();
        renderApp();
        window.alert(formatLegacyImportSuccess(summary));
      } catch (error) {
        if (error?.status === 401) throw error;
        window.alert(formatLegacyImportError(error));
      } finally {
        event.target.value = "";
      }
    }
  };
}

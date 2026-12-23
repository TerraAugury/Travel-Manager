import { listHotelNames } from "./api.js";
import { ensureDatalist, esc } from "./html.js";

export function bindHotelNameAutocomplete({ getToken }) {
  const input = document.getElementById("hotel-name");
  if (!input || input.dataset.hotelBound === "1") return;
  const list = ensureDatalist("hotel-name-list");
  input.dataset.hotelBound = "1";
  input.setAttribute("list", list.id);
  const sync = async () => {
    const token = getToken?.();
    if (!token) return;
    try {
      const names = await listHotelNames(token);
      list.innerHTML = names.map((name) => `<option value="${esc(name)}"></option>`).join("");
    } catch {
      list.innerHTML = "";
    }
  };
  input.addEventListener("focus", sync);
}

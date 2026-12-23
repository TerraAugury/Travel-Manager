// Finding a train: from the two stations and the date to a journey the User picks.
import { eventElement } from "./html.js";
import { openingOf } from "./overlay.js";
import { completeJourney, journeyRow } from "./trainJourney.js";
import { goManual, modeOf, say, showMode, showPicked, stations } from "./trainForm.js";

const TYPING_MS = 700; // a time is typed, or turned on a wheel, in several steps

const el = (id) => document.getElementById(id);
const place = ({ latitude, longitude }) => `${latitude},${longitude}`;

// searchTrains(query) and stationAt(latitude, longitude) ask the server.
export function bindTrainSearch({ searchTrains, stationAt }) {
  let found = null; // { search, query, journeys, later } as listed
  let serial = 0;
  let waiting = 0; // the timer of a search that starts when the typing is over

  function stopWaiting() {
    clearTimeout(waiting);
    waiting = 0;
  }
  const hasLeft = (opening) => openingOf("train-overlay") !== opening || el("train-overlay").getAttribute("aria-hidden") === "true";

  // Runs one request at a time; null when the form shows something else by the time of the answer.
  async function ask(button, request) {
    const [opening, mine] = [openingOf("train-overlay"), (serial += 1)];
    const outdated = () => hasLeft(opening) || mine !== serial;
    if (button) button.disabled = true;
    try {
      const answer = await request();
      return outdated() ? null : answer;
    } catch (error) {
      if (!outdated()) goManual(error.message);
      return null;
    } finally {
      if (button) button.disabled = false;
    }
  }

  // What was found, or is on its way, is about something else now.
  function forget() {
    serial += 1;
    stopWaiting();
    found = null;
    el("train-results").innerHTML = "";
    if (modeOf() === "search") say("");
  }
  // Another date or time, once there was a search: its list follows by itself, or the field seems to do nothing.
  function searchAgain() {
    const hasSearched = waiting || el("train-search-btn").disabled || el("train-results").innerHTML;
    forget();
    if (!hasSearched || modeOf() !== "search") return;
    say("Looking for trains…");
    const opening = openingOf("train-overlay");
    waiting = setTimeout(() => {
      waiting = 0;
      if (!hasLeft(opening)) void search();
    }, TYPING_MS);
  }
  function leaveTo(mode) {
    serial += 1;
    stopWaiting();
    showMode(mode);
    say("");
  }

  function list() {
    const { journeys, later, search } = found;
    el("train-results").innerHTML = journeys.map((journey, i) => journeyRow(journey, i, search)).join("")
      + (later ? '<button type="button" class="btn btn-text" data-journey="later">Later trains</button>' : "");
  }

  async function search() {
    stopWaiting();
    const [from, to, date] = [stations.from.picked(), stations.to.picked(), el("train-date").value];
    if (!from || !to || !date) return say("⚠ Choose From, To and the date first. Pick each station from the list.");
    const query = { from: place(from), to: place(to), date, time: el("train-after").value || "00:00", tz: from.timezone };
    el("train-results").innerHTML = "";
    say("Looking for trains…");
    const answer = await ask(el("train-search-btn"), () => searchTrains(query));
    if (!answer) return;
    if (!answer.journeys.length) return goManual("No trains found.");
    found = { ...answer, query, search: { from, to, date } };
    say("Choose your train.");
    list();
  }

  async function showLater() {
    say("Looking for trains…");
    const answer = await ask(null, () => searchTrains({ ...found.query, cursor: found.later }));
    if (!answer) return;
    found = { ...found, journeys: [...found.journeys, ...answer.journeys], later: answer.later };
    say(answer.journeys.length ? "Choose your train." : "No later trains.");
    list();
  }

  async function pick(index) {
    const { from, to } = found.search;
    say("Getting the stations…");
    const trains = await ask(null, () => completeJourney(found.journeys[index], from, to, stationAt));
    if (trains) showPicked(trains);
  }

  el("train-search-btn").addEventListener("click", () => void search());
  el("train-results").addEventListener("click", (event) => {
    const choice = eventElement(event)?.closest("[data-journey]")?.getAttribute("data-journey");
    if (choice === "later") void showLater();
    else if (choice) void pick(Number(choice));
  });
  for (const id of ["train-from", "train-to"]) el(id).addEventListener("input", forget);
  for (const id of ["train-date", "train-after"]) {
    el(id).addEventListener("input", searchAgain);
    el(id).addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || modeOf() !== "search") return;
      event.preventDefault(); // Enter would save the form
      void search();
    });
  }
  el("train-manual-btn").addEventListener("click", () => leaveTo("manual"));
  el("train-again-btn").addEventListener("click", () => leaveTo("search"));
}

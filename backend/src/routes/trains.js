import { parseTrainBody } from "./trainBody.js";
import { registerTripRecordRoutes } from "./tripRecordRoutes.js";

export function registerTrainRoutes(app, deps) {
  // The trains of a journey with changes are added together, or not at all.
  registerTripRecordRoutes(app, deps, { kind: "train", repository: deps.trainsRepository, parseBody: parseTrainBody, several: "trains" });
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function createOfflineRefresh(deps) {
  const {
    api,
    getState,
    setTrips,
    setSelectedTripId,
    setFlights,
    setTrains,
    setHotels,
    setPassengers,
    setOfflineData,
    getOfflineData,
    setOffline,
    sessionEnded
  } = deps;

  // Both return early on a late reply. stored: show this device's copy, without the network.
  async function refreshTrips({ stored = false } = {}) {
    const { token, user } = getState();
    const outdated = () => getState().user !== user;
    let trips = null;
    if (!stored) {
      const failure = await api.listTrips(token).then((items) => { trips = items; }, (error) => error);
      if (outdated()) return;
      if (failure?.status === 401) return sessionEnded();
      setOffline(!trips);
    }
    if (trips) await setOfflineData("trips", trips, user?.id);
    else trips = asArray(await getOfflineData("trips"));
    if (outdated()) return;
    setTrips(trips);
    if (!getState().selectedTripId && trips.length) setSelectedTripId(trips[0].id);
  }

  async function refreshTripDetails({ stored = false } = {}) {
    const { selectedTripId: tripId, token, user } = getState();
    const outdated = () => getState().selectedTripId !== tripId || getState().user !== user;
    if (!tripId) {
      setFlights([]);
      setTrains([]);
      setHotels([]);
      setPassengers([]);
      return;
    }
    const keys = ["flights", "trains", "hotels", "passengers"].map((kind) => `${kind}:${tripId}`);
    let lists = null;
    if (!stored) {
      const requests = [api.listFlights(token, tripId), api.listTrains(token, tripId), api.listHotels(token, tripId), api.listPassengers(token, tripId)];
      const failure = await Promise.all(requests).then((results) => { lists = results; }, (error) => error);
      if (outdated()) return;
      if (failure?.status === 401) return sessionEnded();
      setOffline(!lists);
    }
    if (lists) await Promise.all(keys.map((key, i) => setOfflineData(key, lists[i], user?.id)));
    else lists = (await Promise.all(keys.map((key) => getOfflineData(key)))).map(asArray);
    if (outdated()) return;
    setFlights(lists[0]);
    setTrains(lists[1]);
    setHotels(lists[2]);
    setPassengers(lists[3]);
  }

  return {
    refreshTrips,
    refreshTripDetails
  };
}

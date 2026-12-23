// What a boarding pass says differently for flights and for trains.
const WORDS = {
  flight: {
    noun: "flight", Noun: "Flight", stop: "stop", icon: "pass-plane", unknownPlace: "Unknown airport",
    booking: "PNR", noBooking: "No PNR", noNumber: "No flight number"
  },
  train: {
    noun: "train", Noun: "Train", stop: "change", icon: "pass-plane pass-train", unknownPlace: "Unknown station",
    booking: "Booking reference", noBooking: "No booking reference", noNumber: "No train number"
  }
};

export const wordsFor = ({ kind }) => WORDS[kind] || WORDS.flight;

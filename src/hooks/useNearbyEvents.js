import { useCallback, useRef, useState } from "react";
import axiosInstance from "../utils/axiosInstance";

// Story 63: "Near me". The browser's location (asked for only when the
// viewer taps the button, and rounded to ~1 km here, before it's sent) or a
// typed city / ZIP. The location is never saved anywhere.

const round2 = (x) => Math.round(x * 100) / 100;

export function useNearbyEvents() {
  const [status, setStatus] = useState("idle"); // idle | locating | loading | ready | error | denied | notfound
  const [events, setEvents] = useState([]);
  const [center, setCenter] = useState(null);
  const [error, setError] = useState(null);
  const last = useRef(null); // the last search, to rerun with new dates
  const seq = useRef(0);

  const run = useCallback(async (where, range = {}) => {
    last.current = where;
    const mine = ++seq.current;
    setStatus("loading");
    setError(null);
    try {
      const params = where.place
        ? { place: where.place, ...range }
        : { lat: round2(where.lat), lng: round2(where.lng), ...range };
      const res = await axiosInstance.get("/events/nearby", { params });
      if (mine !== seq.current) return;
      setEvents(res.data?.events ?? []);
      setCenter(res.data?.center ?? null);
      setStatus("ready");
    } catch (err) {
      if (mine !== seq.current) return;
      if (err?.response?.status === 404) {
        setStatus("notfound");
      } else {
        setStatus("error");
        setError(err?.response?.data?.message || "Couldn't load events near you.");
      }
    }
  }, []);

  /** Ask the browser for the viewer's location, then search there. */
  const locateMe = useCallback(
    (range) => {
      if (!navigator.geolocation) {
        setStatus("denied");
        return;
      }
      setStatus("locating");
      navigator.geolocation.getCurrentPosition(
        (pos) => run({ lat: pos.coords.latitude, lng: pos.coords.longitude }, range),
        () => setStatus("denied"),
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 }
      );
    },
    [run]
  );

  const searchPlace = useCallback((place, range) => run({ place }, range), [run]);

  /** Same place, new dates. */
  const rerun = useCallback((range) => last.current && run(last.current, range), [run]);

  const replaceEvent = useCallback((id, patch) => {
    setEvents((list) => list.map((e) => (e.event_id === id ? { ...e, ...patch } : e)));
  }, []);

  return { status, events, center, error, locateMe, searchPlace, rerun, replaceEvent };
}

import React, { Suspense, lazy, useCallback, useState } from "react";
import { useNearbyEvents } from "../../hooks/useNearbyEvents";
import { dateRange } from "../../utils/eventDates";
import EventCard from "./EventCard";
import styles from "./Nearby.module.css";

// "Near me" (Story 63): events within 25 miles, closest first, as a list
// or on a map. The browser asks for the location only when the viewer taps
// the button; it's rounded to ~1 km and never saved. Or type a city / ZIP.
//
// Only events from verified artists, approved hosts, and Ticketmaster tour
// dates have a place on the map, so only they show here.

const EventsMap = lazy(() => import("./EventsMap"));

const WHEN = [
  { id: "any", label: "Any day" },
  { id: "tonight", label: "Tonight" },
  { id: "weekend", label: "This weekend" },
];

export default function NearbyEvents({ currentUser }) {
  const nearby = useNearbyEvents();
  const [when, setWhen] = useState("any");
  const [place, setPlace] = useState("");
  const [view, setView] = useState("list");

  const pickWhen = (id) => {
    setWhen(id);
    nearby.rerun(dateRange(id));
  };

  const focusCard = useCallback((id) => {
    setView("list");
    requestAnimationFrame(() => document.getElementById(`event-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, []);

  const searched = ["loading", "ready", "notfound", "error"].includes(nearby.status) || nearby.center;

  return (
    <section className={styles.nearby} aria-label="Events near you">
      <div className={styles.finder}>
        <button type="button" className={styles.locateBtn} onClick={() => nearby.locateMe(dateRange(when))} disabled={nearby.status === "locating"}>
          {nearby.status === "locating" ? "Finding you…" : "📍 Use my location"}
        </button>
        <span className={styles.or}>or</span>
        <form
          className={styles.placeForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (place.trim()) nearby.searchPlace(place.trim(), dateRange(when));
          }}
        >
          <input
            className={styles.placeInput}
            type="text"
            placeholder="City or ZIP"
            aria-label="City or ZIP"
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            maxLength={120}
          />
          <button type="submit" className={styles.searchBtn} disabled={!place.trim()}>
            Search
          </button>
        </form>
      </div>
      <p className={styles.privacy}>Your location is only used for this search and is never saved.</p>

      {nearby.status === "denied" && (
        <p className={styles.notice} role="status">
          Location is off for this site. Type a city or ZIP instead.
        </p>
      )}

      {searched && (
        <>
          <div className={styles.toolbar}>
            <div className={styles.chips} role="group" aria-label="When">
              {WHEN.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  className={when === w.id ? styles.chipOn : styles.chip}
                  aria-pressed={when === w.id}
                  onClick={() => pickWhen(w.id)}
                >
                  {w.label}
                </button>
              ))}
            </div>
            <div className={styles.chips} role="group" aria-label="View">
              {["list", "map"].map((v) => (
                <button
                  key={v}
                  type="button"
                  className={view === v ? styles.chipOn : styles.chip}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {v === "list" ? "List" : "Map"}
                </button>
              ))}
            </div>
          </div>

          {nearby.status === "loading" && <p className={styles.notice}>Looking for events…</p>}
          {nearby.status === "notfound" && <p className={styles.notice} role="status">Couldn't find that place. Try a city and state, or a ZIP.</p>}
          {nearby.status === "error" && <p className={styles.notice} role="alert">{nearby.error}</p>}

          {nearby.status === "ready" && (
            <>
              <p className={styles.count}>
                {nearby.events.length === 0
                  ? "Nothing within 25 miles yet."
                  : `${nearby.events.length} ${nearby.events.length === 1 ? "event" : "events"} within 25 miles`}
              </p>
              {view === "map" ? (
                <Suspense fallback={<p className={styles.notice}>Loading the map…</p>}>
                  <EventsMap center={nearby.center} events={nearby.events} onSelect={focusCard} />
                </Suspense>
              ) : (
                <div className={styles.list}>
                  {nearby.events.map((ev) => (
                    <div key={ev.event_id} id={`event-${ev.event_id}`}>
                      <EventCard
                        event={ev}
                        currentUser={currentUser}
                        onChange={(updated) => nearby.replaceEvent(ev.event_id, { ...updated, distance_mi: ev.distance_mi })}
                        onDelete={() => nearby.rerun(dateRange(when))}
                      />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

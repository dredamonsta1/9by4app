// src/components/Events/Events.jsx
import React, { useState, useEffect, useCallback } from "react";
import axiosInstance from "../../utils/axiosInstance";
import { useSelector } from "react-redux";
import EventCreator from "../EventCreator/EventCreator";
import EventCard from "./EventCard";
import NearbyEvents from "./NearbyEvents";
import styles from "./Events.module.css";

// The events page: everything upcoming, or "Near me" (Story 63).

function Events() {
  const { user } = useSelector((state) => state.auth);
  const currentUser = user ? { id: user.id ?? user.user_id, role: user.role } : null;
  const [tab, setTab] = useState("upcoming");
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/events", { params: { include: "imported" } });
      setEvents(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to fetch events:", err);
      setError("Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  return (
    <div className={styles.container}>
      <div className={styles.content}>
        <h1 className={styles.pageTitle}>Events</h1>

        {user && <EventCreator onEventCreated={fetchEvents} />}

        <div className={styles.tabs} role="tablist" aria-label="Events">
          {[
            ["upcoming", "Upcoming"],
            ["nearby", "Near me"],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? styles.tabOn : styles.tab}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "nearby" ? (
          <NearbyEvents currentUser={currentUser} />
        ) : (
          <>
            {error && <div className={styles.errorState}>{error}</div>}
            {loading ? (
              <div className={styles.loadingState}>Loading events...</div>
            ) : events.length === 0 ? (
              <div className={styles.emptyState}>No upcoming events. Be the first to add one!</div>
            ) : (
              <div className={styles.eventsList}>
                {events.map((ev) => (
                  <EventCard
                    key={ev.event_id}
                    event={ev}
                    currentUser={currentUser}
                    onDelete={fetchEvents}
                    onChange={(updated) =>
                      setEvents((list) => list.map((e) => (e.event_id === ev.event_id ? updated : e)))
                    }
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default Events;

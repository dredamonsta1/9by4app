import React, { useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./Events.module.css";

// The host's RSVP list (Story 63). For events whose address is for approved
// guests only, the host approves or declines each person; approved people
// then see the address.

export default function RsvpManager({ eventId }) {
  const [rsvps, setRsvps] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    axiosInstance
      .get(`/events/${eventId}/rsvps`)
      .then((res) => active && setRsvps(Array.isArray(res.data) ? res.data : []))
      .catch(() => active && setError("Couldn't load RSVPs."));
    return () => {
      active = false;
    };
  }, [eventId]);

  const decide = async (userId, status) => {
    try {
      await axiosInstance.patch(`/events/${eventId}/rsvps/${userId}`, { status });
      setRsvps((list) => list.map((r) => (r.user_id === userId ? { ...r, status } : r)));
    } catch {
      setError("Couldn't save that. Try again.");
    }
  };

  if (error) return <p className={styles.rsvpError} role="alert">{error}</p>;
  if (rsvps == null) return <p className={styles.rsvpState}>Loading RSVPs…</p>;
  if (rsvps.length === 0) return <p className={styles.rsvpState}>No RSVPs yet.</p>;

  return (
    <ul className={styles.rsvpList} aria-label="RSVPs">
      {rsvps.map((r) => (
        <li key={r.user_id} className={styles.rsvpItem}>
          <span className={styles.rsvpName}>{r.username}</span>
          {r.status === "pending" ? (
            <span className={styles.rsvpDecide}>
              <button type="button" className={styles.rsvpBtn} onClick={() => decide(r.user_id, "approved")}>
                Approve
              </button>
              <button type="button" className={styles.rsvpLink} onClick={() => decide(r.user_id, "declined")}>
                Decline
              </button>
            </span>
          ) : (
            <span className={r.status === "approved" ? styles.rsvpGoing : styles.rsvpState}>
              {r.status === "approved" ? "Approved" : "Declined"}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

import React, { useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../../utils/axiosInstance";
import { formatEventDate, formatEventTime } from "../../utils/eventDates";
import ModerationMenu from "../Moderation/ModerationMenu";
import RsvpManager from "./RsvpManager";
import styles from "./Events.module.css";

// One event (Story 63 adds distance, the address rules, RSVPs and tickets).
//
// The address is only there when this viewer may see it: the host chose
// everyone, signed-in users, or guests they approved. Otherwise the API
// sends null and a reason, and the card says how to get it.

const HIDDEN = {
  sign_in: "Sign in to see the address",
  rsvp_approval: "Address shared with approved guests",
};

function RsvpControl({ event, signedIn, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const approvalOnly = event.address_visibility === "approved";

  if (!signedIn) {
    return (
      <Link to="/login" className={styles.rsvpBtn}>
        Sign in to RSVP
      </Link>
    );
  }

  const act = async (method) => {
    setBusy(true);
    setError(null);
    try {
      await axiosInstance[method](`/events/${event.event_id}/rsvp`);
      // Reload the event: an approved RSVP can reveal the address.
      const res = await axiosInstance.get(`/events/${event.event_id}`);
      onChanged(res.data);
    } catch (err) {
      setError(err?.response?.data?.message || "Couldn't update your RSVP.");
    } finally {
      setBusy(false);
    }
  };

  let control;
  switch (event.my_rsvp) {
    case "pending":
      control = (
        <>
          <span className={styles.rsvpState}>Requested, waiting for the host</span>
          <button type="button" className={styles.rsvpLink} onClick={() => act("delete")} disabled={busy}>
            Cancel
          </button>
        </>
      );
      break;
    case "approved":
      control = (
        <>
          <span className={styles.rsvpGoing}>You're going ✓</span>
          <button type="button" className={styles.rsvpLink} onClick={() => act("delete")} disabled={busy}>
            Cancel
          </button>
        </>
      );
      break;
    case "declined":
      control = <span className={styles.rsvpState}>The host didn't approve this RSVP</span>;
      break;
    default:
      control = (
        <button type="button" className={styles.rsvpBtn} onClick={() => act("post")} disabled={busy}>
          {busy ? "…" : approvalOnly ? "Request to come" : "RSVP"}
        </button>
      );
  }

  return (
    <div className={styles.rsvpRow}>
      {control}
      {error && <span className={styles.rsvpError} role="alert">{error}</span>}
    </div>
  );
}

/**
 * @param event        an event from the API
 * @param currentUser  { id, role } or null
 * @param onDelete     () after it's deleted
 * @param onChange     (updatedEvent) after an RSVP changes
 */
export default function EventCard({ event, currentUser, onDelete, onChange }) {
  const [deleting, setDeleting] = useState(false);
  const [showRsvps, setShowRsvps] = useState(false);
  const signedIn = !!currentUser;
  const mine = event.is_mine;
  const isAdmin = currentUser?.role === "admin";
  const imported = event.source !== "stanbox";

  const handleDelete = async () => {
    if (!window.confirm("Delete this event?")) return;
    setDeleting(true);
    try {
      await axiosInstance.delete(`/events/${event.event_id}`);
      onDelete?.();
    } catch {
      setDeleting(false);
    }
  };

  const time = formatEventTime(event.event_time);
  const host = imported ? event.artist_name : event.username;

  return (
    <article className={styles.eventCard} aria-label={event.title}>
      {event.flyer_url && <img src={event.flyer_url} alt="" className={styles.flyerImage} />}
      <div className={styles.eventBody}>
        <div className={styles.eventTop}>
          <h3 className={styles.eventTitle}>{event.title}</h3>
          {event.distance_mi != null && (
            <span className={styles.distance}>{event.distance_mi} mi away</span>
          )}
        </div>
        <div className={styles.eventMeta}>
          <span className={styles.eventDate}>{formatEventDate(event.event_date)}</span>
          {time && <span className={styles.eventTime}>{time}</span>}
        </div>
        {(event.venue || event.city) && (
          <p className={styles.eventLocation}>{[event.venue, event.city].filter(Boolean).join(", ")}</p>
        )}
        {event.address ? (
          <p className={styles.eventAddress}>📍 {event.address}</p>
        ) : (
          event.address_hidden_reason && (
            <p className={styles.eventAddressHidden}>🔒 {HIDDEN[event.address_hidden_reason]}</p>
          )
        )}
        {host && <p className={styles.eventPostedBy}>{imported ? host : `Posted by ${host}`}</p>}

        <div className={styles.eventActions}>
          {imported ? (
            event.ticket_url && (
              <a href={event.ticket_url} target="_blank" rel="noopener noreferrer" className={styles.rsvpBtn}>
                Tickets on Ticketmaster ↗
              </a>
            )
          ) : mine ? (
            <button type="button" className={styles.rsvpLink} onClick={() => setShowRsvps((v) => !v)} aria-expanded={showRsvps}>
              {showRsvps ? "Hide RSVPs" : "RSVPs"}
            </button>
          ) : (
            <>
              <RsvpControl event={event} signedIn={signedIn} onChanged={(e) => onChange?.(e)} />
              {event.ticket_url && (
                <a href={event.ticket_url} target="_blank" rel="noopener noreferrer" className={styles.rsvpLink}>
                  Tickets ↗
                </a>
              )}
            </>
          )}
          {(mine || isAdmin) && !imported && (
            <button className={styles.deleteBtn} onClick={handleDelete} disabled={deleting}>
              {deleting ? "…" : "Delete"}
            </button>
          )}
          {signedIn && !mine && !imported && event.user_id && (
            <ModerationMenu
              reportLabel="Report this event"
              reportTarget={{ type: "event", id: event.event_id, preview: `Event: ${event.title}` }}
              userId={event.user_id}
              username={event.username}
              onBlocked={() => onDelete?.()}
            />
          )}
        </div>

        {mine && showRsvps && <RsvpManager eventId={event.event_id} />}
      </div>
    </article>
  );
}

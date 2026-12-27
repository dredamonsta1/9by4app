import React, { useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./UserAudit.module.css";

// Story 63 follow-up: approve someone as an event host. Their events get a
// place on the map and show in "Near me", including upcoming ones they
// posted before. Removing takes them off (verified artists keep theirs).

export function hostNote(data) {
  const n = (k, one, many) => `${data[k]} ${data[k] === 1 ? one : many}`;
  if (data.is_event_host && data.events_to_place > 0)
    return `Adding ${n("events_to_place", "upcoming event", "upcoming events")} to the map`;
  if (!data.is_event_host && data.events_removed > 0)
    return `Took ${n("events_removed", "event", "events")} off the map`;
  return null;
}
export default function EventHostToggle({ user, onChange }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const on = !!user.is_event_host;

  const toggle = async () => {
    setSaving(true);
    setError(null);
    setNote(null);
    try {
      const res = await axiosInstance.patch(`/admin/users/${user.user_id}/event-host`, { is_event_host: !on });
      onChange?.(!!res.data.is_event_host);
      setNote(hostNote(res.data));
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't update.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.invites}>
      <label className={styles.hostToggle}>
        <input
          type="checkbox"
          checked={on}
          disabled={saving}
          onChange={toggle}
          aria-label={`${user.username} is an event host`}
        />
        <span>{saving ? "..." : on ? "Host" : "No"}</span>
      </label>
      {note && <span className={styles.inviteDone} role="status">{note}</span>}
      {error && <span className={styles.inviteError} role="alert">{error}</span>}
    </div>
  );
}

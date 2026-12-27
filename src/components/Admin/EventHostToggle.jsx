import React, { useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./UserAudit.module.css";

// Story 63 follow-up: approve someone as an event host. Their new events get
// a place on the map and show in "Near me". Verified artists don't need it;
// their events already do.
export default function EventHostToggle({ user, onChange }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const on = !!user.is_event_host;

  const toggle = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await axiosInstance.patch(`/admin/users/${user.user_id}/event-host`, { is_event_host: !on });
      onChange?.(!!res.data.is_event_host);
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
      {error && <span className={styles.inviteError} role="alert">{error}</span>}
    </div>
  );
}

import React, { useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./UserAudit.module.css";

// One row's invite count plus an "add" control (Story 48 follow-up). The API
// adds to whatever they have; the automatic grants (3 when invite-only
// starts, 50 for verified artists) add on top later, so nothing is lost.
export default function InviteTopUp({ user, onChange }) {
  const [amount, setAmount] = useState(3);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [added, setAdded] = useState(null);

  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 500;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    setError(null);
    setAdded(null);
    try {
      const res = await axiosInstance.patch(`/admin/users/${user.user_id}/invites`, { add: amount });
      onChange?.(res.data.invites_left);
      setAdded(amount);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't add invites.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={styles.invites} onSubmit={submit}>
      <span className={styles.inviteCount} aria-label={`${user.username} has ${user.invites_left ?? 0} invites`}>
        {user.invites_left ?? 0}
      </span>
      <input
        className={styles.inviteInput}
        type="number"
        min={1}
        max={500}
        value={Number.isNaN(amount) ? "" : amount}
        onChange={(e) => setAmount(e.target.valueAsNumber)}
        aria-label={`Invites to add for ${user.username}`}
      />
      <button type="submit" className={styles.inviteBtn} disabled={saving || !valid}>
        {saving ? "..." : "Add"}
      </button>
      {added != null && <span className={styles.inviteDone} role="status">+{added}</span>}
      {error && <span className={styles.inviteError} role="alert">{error}</span>}
    </form>
  );
}

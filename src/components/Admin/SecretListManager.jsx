import React, { useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./SecretListManager.module.css";

// Story 48 round 2: the secret waitlist. People who made a list while
// signup was invite-only, with the artists they picked, so you can tell a
// real fan from a drive-by. Approving emails them an invite; when they sign
// up, their list becomes their Top 20. Lists older than 90 days drop off.

export default function SecretListManager() {
  const [lists, setLists] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    axiosInstance
      .get("/admin/guest-lists")
      .then((res) => setLists(res.data?.lists ?? []))
      .catch(() => setError("Couldn't load the secret waitlist."));
  }, []);

  const approve = async (list) => {
    setBusy(list.guest_list_id);
    try {
      const res = await axiosInstance.post(`/admin/guest-lists/${list.guest_list_id}/approve`);
      setLists((all) => all.map((l) => (l.guest_list_id === list.guest_list_id ? { ...l, status: "approved", email_sent: res.data.email_sent } : l)));
    } catch {
      setError(`Couldn't approve ${list.email}.`);
    } finally {
      setBusy(null);
    }
  };

  if (error) return <p className={styles.error} role="alert">{error}</p>;
  if (lists == null) return <p className={styles.muted}>Loading…</p>;
  if (lists.length === 0) return <p className={styles.muted}>Nobody yet. Lists show up here once signup is invite-only.</p>;

  return (
    <ul className={styles.list} aria-label="Secret waitlist">
      {lists.map((l) => (
        <li key={l.guest_list_id} className={styles.row}>
          <div className={styles.who}>
            <span className={styles.email}>{l.email}</span>
            <span className={styles.muted}>{l.artists.length} artists · {new Date(l.updated_at).toLocaleDateString()}</span>
          </div>
          <p className={styles.picks}>{l.artists.map((a) => a.artist_name).join(", ")}</p>
          {l.status === "pending" ? (
            <button type="button" className={styles.approve} onClick={() => approve(l)} disabled={busy === l.guest_list_id}>
              {busy === l.guest_list_id ? "Approving…" : "Let them in"}
            </button>
          ) : (
            <span className={styles.approved}>
              Approved{l.email_sent === false ? " (email failed)" : ""}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

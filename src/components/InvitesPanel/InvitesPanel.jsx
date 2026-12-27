import React, { useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./InvitesPanel.module.css";

// "Your invites" (Story 48 round 2): your link, how many invites you have,
// and what unlocks them. Fans get 3, verified artists 50.

export default function InvitesPanel() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    axiosInstance
      .get("/invites/me")
      .then((res) => active && setData(res.data))
      .catch(() => active && setError(true));
    return () => {
      active = false;
    };
  }, []);

  if (error || !data) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  let note;
  if (!data.closed) {
    note = "Signup is open right now, so friends can join straight away. Share your link and we'll remember you brought them in.";
  } else if (data.needs_artists > 0) {
    note = `Add ${data.needs_artists} more ${data.needs_artists === 1 ? "artist" : "artists"} to your Top 20 to get 3 invites.`;
  } else if (data.invites_left === 0) {
    note = "You've used all your invites.";
  } else {
    note = data.granted === "artist" ? "Share this with your fans. Each signup uses one invite." : "Each friend who joins uses one invite.";
  }

  return (
    <section className={styles.panel} aria-labelledby="invites-title">
      <h2 id="invites-title" className={styles.title}>
        {data.granted === "artist" ? "Invite your fans" : "Invite friends"}
        {data.closed && <span className={styles.count}>{data.invites_left} left</span>}
      </h2>
      <p className={styles.note}>{note}</p>
      <div className={styles.linkRow}>
        <input className={styles.link} value={data.link} readOnly aria-label="Your invite link" onFocus={(e) => e.target.select()} />
        <button type="button" className={styles.copy} onClick={copy}>
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </section>
  );
}

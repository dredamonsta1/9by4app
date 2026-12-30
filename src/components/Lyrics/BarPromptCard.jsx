import React from "react";
import { Link } from "react-router-dom";
import { formatPromptTime } from "../../utils/lyricsApi";
import styles from "./Lyrics.module.css";

// A Bar of the week prompt in the feed (posted by the StanBox account).
// Drawn in place of the post text; the button opens the prompt page, where
// fans enter and see the entries.
export default function BarPromptCard({ prompt }) {
  const p = prompt;
  const open = p.ends_at && new Date(p.ends_at).getTime() > Date.now();
  const entries = p.entry_count ?? 0;
  return (
    <div className={styles.promptCard}>
      <span className={styles.kicker}>🎤 Bar of the week</span>
      <p className={styles.promptTitle}>{p.title}</p>
      <p className={styles.pickerMuted}>
        {entries} {entries === 1 ? "entry" : "entries"} ·{" "}
        {open ? `closes ${formatPromptTime(p.ends_at)}` : "closed"}
      </p>
      <Link to={`/bars/prompts/${p.id}`} className={styles.primaryBtn}>
        {open ? "Enter or vote" : "See the entries"}
      </Link>
    </div>
  );
}

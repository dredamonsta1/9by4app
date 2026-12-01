import React, { useState } from "react";
import { setAnnotationVote } from "../../utils/lyricsApi";
import styles from "./Lyrics.module.css";

// Upvote an annotation. Optimistic: flips at once, rolls back if the server
// says no. Guests and the annotation's author see the count but can't vote.
export default function UpvoteButton({ annotation, canVote, onChange }) {
  const [voted, setVoted] = useState(!!annotation.voted);
  const [count, setCount] = useState(annotation.vote_count ?? 0);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!canVote || busy) return;
    const next = !voted;
    const prev = { voted, count };
    setVoted(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    setBusy(true);
    try {
      const res = await setAnnotationVote(annotation.id, next);
      setVoted(res.voted);
      setCount(res.vote_count);
      onChange?.({ ...annotation, voted: res.voted, vote_count: res.vote_count });
    } catch {
      setVoted(prev.voted);
      setCount(prev.count);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`${styles.upvote} ${voted ? styles.upvoteOn : ""}`}
      onClick={toggle}
      disabled={!canVote}
      aria-pressed={voted}
      aria-label={voted ? `Remove upvote (${count})` : `Upvote (${count})`}
      title={canVote ? undefined : "Sign in to upvote. You can't upvote your own note."}
    >
      ▲ <span>{count}</span>
    </button>
  );
}

import React from "react";
import { REACTIONS } from "./roomReactions";
import styles from "./ReactionControls.module.css";

// The reaction buttons in the controls bar, and the layer the reactions
// float up through over the stage (Story 62). Logic: roomReactions.js.

/**
 * One tap sends one reaction. `emotes` (the host's custom emotes) come first
 * when the viewer may send them (Story 62b).
 */
export function ReactionBar({ onReact, emotes = [], onReactEmote }) {
  return (
    <div className={styles.bar} role="group" aria-label="React">
      {emotes.map((em) => (
        <button
          key={`e-${em.code}`}
          type="button"
          className={styles.reactBtn}
          aria-label={`React :${em.code}:`}
          onClick={() => onReactEmote?.(em.code)}
        >
          <img src={em.image_url} alt="" className={styles.emoteImg} />
        </button>
      ))}
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          className={styles.reactBtn}
          aria-label={`React ${emoji}`}
          onClick={() => onReact(emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}

/**
 * Hidden from screen readers: a burst of reactions read aloud would drown
 * out the room. With reduced motion they fade in place instead of rising.
 */
export function ReactionLayer({ reactions }) {
  return (
    <div className={styles.layer} aria-hidden="true" data-testid="reaction-layer">
      {reactions.map((r) => (
        <span
          key={r.id}
          className={r.mine ? styles.floatMine : styles.float}
          style={{ left: `${r.x}%` }}
        >
          {r.emote ? <img src={r.emote.image_url} alt="" className={styles.floatEmote} /> : r.emoji}
        </span>
      ))}
    </div>
  );
}

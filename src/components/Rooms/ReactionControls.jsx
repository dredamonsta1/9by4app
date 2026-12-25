import React from "react";
import { REACTIONS } from "./roomReactions";
import styles from "./ReactionControls.module.css";

// The reaction buttons in the controls bar, and the layer the reactions
// float up through over the stage (Story 62). Logic: roomReactions.js.

/** One tap sends one reaction. */
export function ReactionBar({ onReact }) {
  return (
    <div className={styles.bar} role="group" aria-label="React">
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
          {r.emoji}
        </span>
      ))}
    </div>
  );
}

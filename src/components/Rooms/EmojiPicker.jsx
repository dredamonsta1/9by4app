import React, { useEffect, useRef, useState } from "react";
import styles from "./EmojiPicker.module.css";

// A small emoji picker for the room chat box (Story 62). Phones already have
// emoji on the keyboard; desktop had no way in. A fixed set rather than a
// full picker library: no new dependency, and it covers what people send.

export const CHAT_EMOJIS = [
  "🔥", "❤️", "😂", "🤣", "😍", "🥹", "😭", "😮",
  "😤", "🤯", "😎", "🤔", "🙏", "👏", "🙌", "💯",
  "👀", "💀", "🎶", "🎤", "🎧", "💿", "🎹", "🥁",
  "🎸", "🎺", "✨", "⚡", "🌊", "🚀", "👑", "💎",
];

/**
 * @param onPick  (emoji) called with the chosen emoji
 */
export default function EmojiPicker({ onPick }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const toggleRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        ref={toggleRef}
        type="button"
        className={styles.toggle}
        aria-label="Add emoji"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((o) => !o)}
      >
        🙂
      </button>
      {open && (
        <div className={styles.panel} role="group" aria-label="Emoji">
          {CHAT_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={styles.emoji}
              onClick={() => {
                onPick(emoji);
                setOpen(false);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

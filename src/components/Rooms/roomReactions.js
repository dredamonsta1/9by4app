// Live reactions in rooms (Story 62): tap an emoji and it floats up over the
// stage for everyone in the room, like reactions on Instagram Live.
//
// A reaction is a LiveKit data message, same shape as chat (Room.jsx `MSG`)
// and the same on iOS (NineByFour/Rooms/RoomMessage.swift):
//
//     {"type":"reaction","payload":{"emoji":"🔥"}}
//
// - Only the emojis in REACTIONS are shown, so the message can't carry text
//   or anything else. Anything else is dropped.
// - Each person can send a few a second. The limit is enforced on receipt
//   too, so a modified client can't flood everyone's screen.
// - Nothing is stored: a reaction only exists while it floats.
// - Blocked people's reactions are dropped with the rest of their messages.

import { useCallback, useEffect, useRef, useState } from "react";

export const REACTION_TYPE = "reaction";

export const REACTIONS = ["🔥", "❤️", "😂", "👏", "🙌", "💯"];

const REACTION_SET = new Set(REACTIONS);

/** Is this one of the room reactions? */
export const isReaction = (emoji) => typeof emoji === "string" && REACTION_SET.has(emoji);

/** At most this many reactions per person in RATE_WINDOW_MS. */
export const RATE_LIMIT = 4;
export const RATE_WINDOW_MS = 1000;

/** How long a reaction floats before it's removed. */
export const FLOAT_MS = 2600;

/** Most reactions on screen at once; the oldest go first. */
export const MAX_ON_SCREEN = 40;

/**
 * A per-key sliding-window limiter: allow(key, now) is true for at most
 * `limit` calls per `windowMs` for each key.
 */
export function createRateLimiter(limit = RATE_LIMIT, windowMs = RATE_WINDOW_MS) {
  const hits = new Map();
  return function allow(key, now = Date.now()) {
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return false;
    }
    recent.push(now);
    hits.set(key, recent);
    return true;
  };
}

let nextId = 1;

/**
 * The reactions floating over the stage.
 *
 * @param send  (message) publish a data message to the room
 * @returns {{ reactions, react, receive }}
 *   reactions: [{ id, emoji, x, mine }] currently on screen
 *   react(emoji): the viewer reacts (shown at once, sent to the room)
 *   receive(identity, payload): a reaction from someone else arrived
 */
export function useRoomReactions(send) {
  const [reactions, setReactions] = useState([]);
  const timers = useRef(new Set());
  const ownLimit = useRef(createRateLimiter());
  const othersLimit = useRef(createRateLimiter());

  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  const show = useCallback((emoji, mine) => {
    const id = nextId++;
    // Spread across the stage, kept off the edges.
    const x = 10 + Math.random() * 80;
    setReactions((prev) => [...prev, { id, emoji, x, mine }].slice(-MAX_ON_SCREEN));
    const t = setTimeout(() => {
      timers.current.delete(t);
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, FLOAT_MS);
    timers.current.add(t);
  }, []);

  const react = useCallback(
    (emoji) => {
      if (!isReaction(emoji) || !ownLimit.current("me")) return false;
      show(emoji, true);
      send({ type: REACTION_TYPE, payload: { emoji } });
      return true;
    },
    [send, show]
  );

  const receive = useCallback(
    (identity, payload) => {
      const emoji = payload?.emoji;
      if (!identity || !isReaction(emoji) || !othersLimit.current(identity)) return;
      show(emoji, false);
    },
    [show]
  );

  return { reactions, react, receive };
}

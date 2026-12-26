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
//
// Story 62b adds the host's custom emotes: {"type":"reaction","payload":
// {"emote":"fire"}}. Only shown when the code is one of the host's and the
// sender's server-signed room metadata says "emotes": true. Older apps see
// no "emoji" and drop it.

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
 * @param send     (message) publish a data message to the room
 * @param options  { emotesByCode: Map<code, emote>, canEmote: boolean }
 * @returns {{ reactions, react, reactEmote, receive }}
 *   reactions: [{ id, emoji?, emote?, x, mine }] currently on screen
 *   react(emoji): the viewer reacts (shown at once, sent to the room)
 *   reactEmote(code): the same with one of the host's emotes
 *   receive(identity, payload, senderMayEmote): someone else's reaction
 */
export function useRoomReactions(send, { emotesByCode, canEmote = false } = {}) {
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

  const emotes = useRef(emotesByCode);
  emotes.current = emotesByCode;
  const mayEmote = useRef(canEmote);
  mayEmote.current = canEmote;

  const show = useCallback((what, mine) => {
    const id = nextId++;
    // Spread across the stage, kept off the edges.
    const x = 10 + Math.random() * 80;
    setReactions((prev) => [...prev, { id, ...what, x, mine }].slice(-MAX_ON_SCREEN));
    const t = setTimeout(() => {
      timers.current.delete(t);
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, FLOAT_MS);
    timers.current.add(t);
  }, []);

  const react = useCallback(
    (emoji) => {
      if (!isReaction(emoji) || !ownLimit.current("me")) return false;
      show({ emoji }, true);
      send({ type: REACTION_TYPE, payload: { emoji } });
      return true;
    },
    [send, show]
  );

  const reactEmote = useCallback(
    (code) => {
      const emote = emotes.current?.get(code);
      if (!mayEmote.current || !emote || !ownLimit.current("me")) return false;
      show({ emote }, true);
      send({ type: REACTION_TYPE, payload: { emote: code } });
      return true;
    },
    [send, show]
  );

  const receive = useCallback(
    (identity, payload, senderMayEmote = false) => {
      if (!identity) return;
      const emoji = payload?.emoji;
      const emote = typeof payload?.emote === "string" ? emotes.current?.get(payload.emote) : null;
      if (isReaction(emoji)) {
        if (othersLimit.current(identity)) show({ emoji }, false);
      } else if (emote && senderMayEmote) {
        if (othersLimit.current(identity)) show({ emote }, false);
      }
    },
    [show]
  );

  return { reactions, react, reactEmote, receive };
}

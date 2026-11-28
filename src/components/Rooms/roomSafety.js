// Report and block in live rooms. The iOS app has them (NineByFourIos #58),
// and Apple reviews the experience as a whole, so the web room needs the same:
// a ⋯ menu on everyone else, and blocking that takes effect immediately.
//
// A LiveKit identity is the StanBox user id as a string (routes/rooms.js
// buildToken); the token metadata also carries { userId }.

import { useCallback, useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";

const parseMeta = (metaStr) => {
  try {
    return JSON.parse(metaStr || "{}");
  } catch {
    return {};
  }
};

/** The StanBox user id behind a participant (or a raw identity), or null. */
export function participantUserId(participantOrIdentity) {
  if (participantOrIdentity == null) return null;
  if (typeof participantOrIdentity === "string" || typeof participantOrIdentity === "number") {
    const n = Number(participantOrIdentity);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  const meta = parseMeta(participantOrIdentity.metadata);
  const fromMeta = Number(meta.userId);
  if (Number.isInteger(fromMeta) && fromMeta > 0) return fromMeta;
  return participantUserId(participantOrIdentity.identity);
}

/** Is this participant (or identity) someone the viewer has blocked? */
export function isBlocked(participantOrIdentity, blockedIds) {
  const id = participantUserId(participantOrIdentity);
  return id != null && blockedIds.has(id);
}

/**
 * The viewer's blocked user ids, loaded once on entering the room, plus
 * anyone blocked from inside it. Blocked people are left out of the stage,
 * the audience, the audio and the chat.
 */
export function useBlockedUserIds() {
  const [blocked, setBlocked] = useState(() => new Set());

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get("/moderation/blocks")
      .then((res) => {
        if (cancelled) return;
        const ids = (Array.isArray(res.data?.blocks) ? res.data.blocks : [])
          .map((b) => Number(b.user_id))
          .filter((n) => Number.isInteger(n) && n > 0);
        setBlocked((prev) => new Set([...prev, ...ids]));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const addBlocked = useCallback((userId) => {
    const n = Number(userId);
    if (!Number.isInteger(n) || n <= 0) return;
    setBlocked((prev) => new Set([...prev, n]));
  }, []);

  return [blocked, addBlocked];
}

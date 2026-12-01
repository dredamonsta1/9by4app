import React, { useState } from "react";
import { toast } from "react-toastify";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./YourMusic.module.css";

const formatWhen = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

/**
 * Where an album stands with its feed announcement (Story 49), and the one
 * action that makes sense from there. State comes from GET /artists/me/albums:
 *   announce null  → made before album drops; never announced
 *   announce false → stealth drop
 *   dropped        → the post is live
 *   otherwise      → announced, waiting on audio and/or the scheduled time
 */
export function dropState(album, now = Date.now()) {
  if (album.announce == null) return "never";
  if (album.announce === false) return "stealth";
  if (album.dropped) return "live";
  if (album.drop_at && new Date(album.drop_at).getTime() > now) return "scheduled";
  return "waiting";
}

export default function DropStatus({ album, onChanged }) {
  const [busy, setBusy] = useState(false);
  const state = dropState(album);
  // Announcing an album with no audio yet only queues it.
  // listenable_at is null for an album with no drop row yet, so fall back to
  // its album-level audio. (Track-only audio is only known server-side.)
  const hasAudio = !!(album.listenable_at || album.audio_cloudinary_public_id);
  const announcedMessage = hasAudio
    ? "Announced in the feed."
    : "It'll be announced as soon as audio is uploaded.";

  const patch = async (body, success) => {
    setBusy(true);
    try {
      await axiosInstance.patch(`/artists/me/albums/${album.album_id}/drop`, body);
      toast.success(success);
      await onChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't update the announcement.");
    } finally {
      setBusy(false);
    }
  };

  const takeDown = () => {
    if (!window.confirm(`Take the "${album.album_name}" post out of the feed?`)) return;
    patch({ announce: false }, "Taken out of the feed.");
  };

  let text;
  let action = null;
  switch (state) {
    case "live":
      text = `Announced in the feed${album.dropped_at ? ` ${formatWhen(album.dropped_at)}` : ""}.`;
      action = (
        <button type="button" className={styles.linkBtn} onClick={takeDown} disabled={busy}>
          Take down
        </button>
      );
      break;
    case "scheduled":
      text = `Scheduled: announced ${formatWhen(album.drop_at)}${
        album.listenable_at ? "" : ", once audio is uploaded"
      }.`;
      action = (
        <button
          type="button"
          className={styles.linkBtn}
          onClick={() => patch({ announce: false }, "Now a stealth drop.")}
          disabled={busy}
        >
          Make it a stealth drop
        </button>
      );
      break;
    case "waiting":
      text = "Will be announced in the feed as soon as audio is uploaded.";
      action = (
        <button
          type="button"
          className={styles.linkBtn}
          onClick={() => patch({ announce: false }, "Now a stealth drop.")}
          disabled={busy}
        >
          Make it a stealth drop
        </button>
      );
      break;
    case "stealth":
      text = "Stealth drop: not announced in the feed.";
      action = (
        <button
          type="button"
          className={styles.linkBtn}
          onClick={() => patch({ announce: true }, announcedMessage)}
          disabled={busy}
        >
          Announce now
        </button>
      );
      break;
    default:
      text = "Not announced in the feed.";
      action = (
        <button
          type="button"
          className={styles.linkBtn}
          onClick={() => patch({ announce: true }, announcedMessage)}
          disabled={busy}
        >
          Announce in the feed
        </button>
      );
  }

  return (
    <div className={styles.dropStatus} data-state={state}>
      <span>{text}</span>
      {action}
    </div>
  );
}

import React, { useState } from "react";
import { Link } from "react-router-dom";
import { LYRICS_MAX_CHARS, saveTrackLyrics } from "../../utils/lyricsApi";
import styles from "./TrackList.module.css";

// Lyrics for one track (Story 50). Opens under the track row in TrackList.
// Publishing needs the rights checkbox; StanBox only shows lyrics the song's
// own artist adds. Removing them leaves fans' notes up with their quoted line.
export default function LyricsEditor({ track, onSaved, onClose }) {
  const [text, setText] = useState(track.lyrics ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const hasLyrics = !!track.lyrics;
  const blank = text.trim().length === 0;

  const save = async (lyrics) => {
    setSaving(true);
    setError(null);
    try {
      const saved = await saveTrackLyrics(track.track_id, lyrics, lyrics === null ? false : confirmed);
      onSaved?.(saved);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save the lyrics.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.lyricsEditor}>
      <label className={styles.lyricsLabel} htmlFor={`lyrics-${track.track_id}`}>
        Lyrics for &ldquo;{track.title}&rdquo;
      </label>
      <textarea
        id={`lyrics-${track.track_id}`}
        className={styles.lyricsInput}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"One line per line, a blank line between verses."}
        rows={10}
        maxLength={LYRICS_MAX_CHARS}
        disabled={saving}
      />
      <label className={styles.lyricsRights}>
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          disabled={saving}
        />
        I wrote these lyrics or have the right to publish them.
      </label>
      <p className={styles.lyricsHint}>
        Fans can annotate any line, and their notes also post to the feed as #bars.
        {hasLyrics && (
          <>
            {" "}
            <Link to={`/lyrics/${track.track_id}`}>See the lyrics page</Link>
          </>
        )}
      </p>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.lyricsActions}>
        <button
          type="button"
          className={styles.saveBtn}
          onClick={() => save(text)}
          disabled={saving || blank || !confirmed}
        >
          {saving ? "Saving…" : hasLyrics ? "Update lyrics" : "Publish lyrics"}
        </button>
        {hasLyrics && (
          <button
            type="button"
            className={styles.removeLyricsBtn}
            onClick={() => save(null)}
            disabled={saving}
            title="Fans' notes stay up, showing the line they quote."
          >
            Remove lyrics
          </button>
        )}
        <button type="button" className={styles.uploadBtn} onClick={onClose} disabled={saving}>
          Close
        </button>
      </div>
    </div>
  );
}

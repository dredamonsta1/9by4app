import React, { useEffect, useState } from "react";
import { errorText, fetchArtistAlbums, searchArtists } from "../../utils/groupsApi";
import styles from "./MessagesPanel.module.css";

export const SEARCH_DELAY_MS = 300;

/**
 * Find music to share in a group: search an artist, then share the artist
 * or one of their albums. `onPick({ type, id, title })` sends it.
 */
const SharePicker = ({ onPick, onClose, sending }) => {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [artist, setArtist] = useState(null);
  const [albums, setAlbums] = useState(null);
  const [error, setError] = useState(null);

  // Debounced search; a newer query wins over a slower older one.
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    let live = true;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const found = await searchArtists(term);
        if (live) {
          setResults(found);
          setError(null);
        }
      } catch (err) {
        if (live) setError(errorText(err, "Search didn't work. Try again."));
      } finally {
        if (live) setSearching(false);
      }
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  const openArtist = async (a) => {
    setArtist(a);
    setAlbums(null);
    try {
      setAlbums(await fetchArtistAlbums(a.artist_id));
    } catch {
      setAlbums([]);
    }
  };

  return (
    <div className={styles.sharePicker} role="dialog" aria-label="Share music">
      <div className={styles.shareHeader}>
        {artist ? (
          <button type="button" className={styles.backButton} onClick={() => setArtist(null)}>
            Back
          </button>
        ) : (
          <span className={styles.chatUsername}>Share music</span>
        )}
        <button type="button" className={styles.textButton} onClick={onClose}>
          Close
        </button>
      </div>

      {!artist && (
        <>
          <input
            className={styles.messageInput}
            placeholder="Search artists…"
            aria-label="Search artists to share"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
          />
          {searching && <p className={styles.shareHint}>Searching…</p>}
          {error && <p className={styles.formError}>{error}</p>}
          {!searching && q.trim().length >= 2 && !results.length && !error && (
            <p className={styles.shareHint}>No artists found.</p>
          )}
          <ul className={styles.shareList}>
            {results.map((a) => (
              <li key={a.artist_id}>
                <button type="button" className={styles.shareRow} onClick={() => openArtist(a)}>
                  {a.image_url ? (
                    <img src={a.image_url} alt="" className={styles.shareThumbRound} />
                  ) : (
                    <span className={styles.shareThumbRound} aria-hidden="true" />
                  )}
                  <span className={styles.shareRowText}>{a.artist_name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {artist && (
        <>
          <button
            type="button"
            className={styles.shareArtistBtn}
            disabled={sending}
            onClick={() => onPick({ type: "artist", id: artist.artist_id, title: artist.artist_name })}
          >
            Share {artist.artist_name}
          </button>
          <p className={styles.shareHint}>{albums === null ? "Loading albums…" : albums.length ? "Or an album:" : "No albums yet."}</p>
          <ul className={styles.shareList}>
            {(albums || []).map((al) => (
              <li key={al.album_id}>
                <button
                  type="button"
                  className={styles.shareRow}
                  disabled={sending}
                  onClick={() => onPick({ type: "album", id: al.album_id, title: al.album_name })}
                >
                  {al.album_image_url ? (
                    <img src={al.album_image_url} alt="" className={styles.shareThumb} />
                  ) : (
                    <span className={styles.shareThumb} aria-hidden="true" />
                  )}
                  <span className={styles.shareRowText}>
                    {al.album_name}
                    {al.year && <span className={styles.shareYear}> · {al.year}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};

export default SharePicker;

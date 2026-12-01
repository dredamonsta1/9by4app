import React, { useEffect, useState } from "react";
import { useLyricSongs, useLyricsPage } from "../../hooks/useLyrics";
import { isAnnotatable } from "../../utils/lyricsApi";
import styles from "./Lyrics.module.css";

// The #bars picker in the composer: choose a song (only songs whose artist
// added lyrics), then the line the post is about. value = { song, lineIndex }.
export default function BarsPicker({ value, onChange }) {
  const [query, setQuery] = useState("");
  const song = value?.song ?? null;

  if (!song) {
    return <SongSearch query={query} setQuery={setQuery} onPick={(s) => onChange({ song: s, lineIndex: null })} />;
  }
  return (
    <LinePicker
      song={song}
      lineIndex={value.lineIndex}
      onLine={(i) => onChange({ song, lineIndex: i })}
      onChangeSong={() => onChange({ song: null, lineIndex: null })}
    />
  );
}

function SongSearch({ query, setQuery, onPick }) {
  const { songs, loading, error } = useLyricSongs(query);
  return (
    <div className={styles.picker}>
      <label className={styles.pickerLabel} htmlFor="bars-song-search">
        Which song?
      </label>
      <input
        id="bars-song-search"
        type="search"
        className={styles.pickerSearch}
        placeholder="Search songs or artists"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {error ? (
        <p className={styles.pickerMuted}>{error}</p>
      ) : loading && songs.length === 0 ? (
        <p className={styles.pickerMuted}>Loading songs…</p>
      ) : songs.length === 0 ? (
        <p className={styles.pickerMuted}>
          {query ? "No songs match." : "No songs have lyrics yet. Artists add them in Your Music."}
        </p>
      ) : (
        <ul className={styles.songList}>
          {songs.map((s) => (
            <li key={s.track_id}>
              <button type="button" className={styles.songOption} onClick={() => onPick(s)}>
                <span className={styles.songTitle}>{s.title}</span>
                <span className={styles.songArtist}>{s.artist_name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LinePicker({ song, lineIndex, onLine, onChangeSong }) {
  const { page, loading, error } = useLyricsPage(song.track_id);
  const lines = page?.lines ?? [];

  // A song whose lyrics were taken down since the search: start over.
  useEffect(() => {
    if (page && lines.length === 0) onChangeSong();
  }, [page, lines.length, onChangeSong]);

  return (
    <div className={styles.picker}>
      <div className={styles.pickerSong}>
        <span>
          <span className={styles.songTitle}>{song.title}</span>{" "}
          <span className={styles.songArtist}>· {song.artist_name}</span>
        </span>
        <button type="button" className={styles.linkBtn} onClick={onChangeSong}>
          Change song
        </button>
      </div>
      <p className={styles.pickerLabel}>Which line?</p>
      {loading ? (
        <p className={styles.pickerMuted}>Loading lyrics…</p>
      ) : error ? (
        <p className={styles.pickerMuted}>{error}</p>
      ) : (
        <ol className={styles.lineList} aria-label="Lyrics">
          {lines.map((line, i) =>
            isAnnotatable(line) ? (
              <li key={i}>
                <button
                  type="button"
                  className={`${styles.lineOption} ${i === lineIndex ? styles.lineOptionOn : ""}`}
                  aria-pressed={i === lineIndex}
                  onClick={() => onLine(i)}
                >
                  {line}
                </button>
              </li>
            ) : (
              <li key={i} className={styles.lineBreak} aria-hidden="true" />
            )
          )}
        </ol>
      )}
    </div>
  );
}

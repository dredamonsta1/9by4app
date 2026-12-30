import React, { useCallback, useEffect, useState } from "react";
import { useArtistSearch, useArtistSongs, useLyricsPage, usePrompts } from "../../hooks/useLyrics";
import {
  ANNOTATION_MAX_CHARS,
  QUOTE_MAX_CHARS,
  isAnnotatable,
  postBreakdown,
  quoteProblem,
} from "../../utils/lyricsApi";
import styles from "./Lyrics.module.css";

// Break down a bar (Story 50): pick a song, the line, then say what it means.
// On a song whose artist added lyrics the fan taps the line; on any other
// song they type it (2 lines, 150 characters: a quote, never the lyrics).
//
//   song        a fixed song (the lyrics page); otherwise the fan picks one
//   promptId    a fixed Bar of the week to enter (the prompt page)
//   offerPrompt offer the open Bar of the week as a checkbox (the composer)
//   onPosted    called with the saved breakdown
export default function BreakdownForm({ song: fixedSong = null, promptId = null, offerPrompt = false, onPosted }) {
  const [song, setSong] = useState(fixedSong);
  const [lineIndex, setLineIndex] = useState(null);
  const [quote, setQuote] = useState("");
  const [note, setNote] = useState("");
  const [enterPrompt, setEnterPrompt] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const { prompts } = usePrompts({ enabled: offerPrompt && !promptId });
  const openPrompt = offerPrompt && !promptId ? prompts.find((p) => p.open) : null;

  const noLyrics = useCallback(() => setSong((s) => ({ ...s, has_lyrics: false })), []);

  const pickSong = (s) => {
    setSong(s);
    setLineIndex(null);
    setQuote("");
    setError(null);
  };

  const typed = song && !song.has_lyrics;
  const quoteError = typed && quote.trim() ? quoteProblem(quote) : null;
  const noteText = note.trim();
  const ready =
    !!song &&
    (typed ? quote.trim() && !quoteError : lineIndex !== null) &&
    noteText.length > 0 &&
    noteText.length <= ANNOTATION_MAX_CHARS &&
    !saving;

  const submit = async (e) => {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await postBreakdown(song.track_id, {
        lineIndex: typed ? null : lineIndex,
        lineText: typed ? quote : null,
        body: noteText,
        promptId: promptId ?? (openPrompt && enterPrompt ? openPrompt.id : null),
      });
      setQuote("");
      setNote("");
      setLineIndex(null);
      if (!fixedSong) setSong(null);
      onPosted?.(saved);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't post your breakdown.");
    } finally {
      setSaving(false);
    }
  };

  if (!song) return <SongPicker onPick={pickSong} />;

  return (
    <form className={styles.picker} onSubmit={submit}>
      {!fixedSong && (
        <div className={styles.pickerSong}>
          <span>
            <span className={styles.songTitle}>{song.title}</span>{" "}
            <span className={styles.songArtist}>· {song.artist_name}</span>
          </span>
          <button type="button" className={styles.linkBtn} onClick={() => pickSong(null)}>
            Change song
          </button>
        </div>
      )}

      {typed ? (
        <>
          <label className={styles.pickerLabel} htmlFor="breakdown-quote">
            The line
          </label>
          <textarea
            id="breakdown-quote"
            className={styles.noteInput}
            placeholder="Type the bar you're breaking down"
            value={quote}
            onChange={(e) => setQuote(e.target.value)}
            rows={2}
          />
          <span className={quoteError ? styles.formError : styles.pickerMuted}>
            {quoteError ?? `Up to 2 lines, ${QUOTE_MAX_CHARS} characters. Quote the bar, not the verse.`}
          </span>
        </>
      ) : (
        <LinePicker
          song={song}
          lineIndex={lineIndex}
          onLine={setLineIndex}
          onNoLyrics={noLyrics}
        />
      )}

      <label className={styles.pickerLabel} htmlFor="breakdown-note">
        What does it mean?
      </label>
      <textarea
        id="breakdown-note"
        className={styles.noteInput}
        placeholder="The reference, the double meaning, why it hits"
        value={note}
        maxLength={ANNOTATION_MAX_CHARS}
        onChange={(e) => setNote(e.target.value)}
        rows={4}
      />

      {openPrompt && (
        <label className={styles.promptCheck}>
          <input type="checkbox" checked={enterPrompt} onChange={(e) => setEnterPrompt(e.target.checked)} />
          Enter Bar of the week: “{openPrompt.title}”
        </label>
      )}

      {error && <p className={styles.formError}>{error}</p>}
      <button type="submit" className={styles.primaryBtn} disabled={!ready}>
        {saving ? "Posting…" : "Post breakdown"}
      </button>
      <span className={styles.pickerMuted}>It also goes to the feed as a #bars post.</span>
    </form>
  );
}

/** Artist first, then their song: there's no title search across every song. */
function SongPicker({ onPick }) {
  const [artistQuery, setArtistQuery] = useState("");
  const [artist, setArtist] = useState(null);
  const [songQuery, setSongQuery] = useState("");
  const artists = useArtistSearch(artist ? "" : artistQuery);
  const songs = useArtistSongs(artist?.artist_id, songQuery);

  if (!artist) {
    const q = artistQuery.trim();
    return (
      <div className={styles.picker}>
        <label className={styles.pickerLabel} htmlFor="breakdown-artist">
          Whose song?
        </label>
        <input
          id="breakdown-artist"
          type="search"
          className={styles.pickerSearch}
          placeholder="Search an artist"
          value={artistQuery}
          onChange={(e) => setArtistQuery(e.target.value)}
          autoFocus
        />
        {q.length < 2 ? null : artists.error ? (
          <p className={styles.pickerMuted}>{artists.error}</p>
        ) : artists.loading && artists.items.length === 0 ? (
          <p className={styles.pickerMuted}>Searching…</p>
        ) : artists.items.length === 0 ? (
          <p className={styles.pickerMuted}>No artists match.</p>
        ) : (
          <ul className={styles.songList} aria-label="Artists">
            {artists.items.map((a) => (
              <li key={a.artist_id}>
                <button type="button" className={styles.songOption} onClick={() => setArtist(a)}>
                  <span className={styles.songTitle}>{a.artist_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className={styles.picker}>
      <div className={styles.pickerSong}>
        <span className={styles.songTitle}>{artist.artist_name}</span>
        <button
          type="button"
          className={styles.linkBtn}
          onClick={() => {
            setArtist(null);
            setSongQuery("");
          }}
        >
          Change artist
        </button>
      </div>
      <label className={styles.pickerLabel} htmlFor="breakdown-song">
        Which song?
      </label>
      <input
        id="breakdown-song"
        type="search"
        className={styles.pickerSearch}
        placeholder="Filter by title"
        value={songQuery}
        onChange={(e) => setSongQuery(e.target.value)}
      />
      {songs.error ? (
        <p className={styles.pickerMuted}>{songs.error}</p>
      ) : songs.loading && songs.items.length === 0 ? (
        <p className={styles.pickerMuted}>Loading songs…</p>
      ) : songs.items.length === 0 ? (
        <p className={styles.pickerMuted}>{songQuery ? "No songs match." : "We don't have songs for this artist yet."}</p>
      ) : (
        <ul className={styles.songList} aria-label="Songs">
          {songs.items.map((s) => (
            <li key={s.track_id}>
              <button type="button" className={styles.songOption} onClick={() => onPick(s)}>
                <span className={styles.songTitle}>{s.title}</span>
                <span className={styles.songArtist}>
                  {s.album_name}
                  {s.has_lyrics ? " · lyrics" : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LinePicker({ song, lineIndex, onLine, onNoLyrics }) {
  const { page, loading, error } = useLyricsPage(song.track_id);
  const lines = page?.lines ?? [];

  // Lyrics taken down since the search: the fan types the line instead.
  useEffect(() => {
    if (page && lines.length === 0) onNoLyrics();
  }, [page, lines.length, onNoLyrics]);

  return (
    <>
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
    </>
  );
}

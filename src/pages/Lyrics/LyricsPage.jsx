import React, { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useLyricsPage } from "../../hooks/useLyrics";
import {
  ANNOTATION_MAX_CHARS,
  annotateLine,
  deleteAnnotation,
  isAnnotatable,
} from "../../utils/lyricsApi";
import { resolveImageUrl } from "../../utils/imageUrl";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import UpvoteButton from "../../components/Lyrics/UpvoteButton";
import BreakdownForm from "../../components/Lyrics/BreakdownForm";
import styles from "../../components/Lyrics/Lyrics.module.css";

// A song's bar breakdowns (Story 50). With the artist's lyrics: the lyrics,
// lines with notes highlighted; picking one opens its notes, the artist's
// own first, then by upvotes. Without: fans quote the line themselves, and
// breakdowns of the same line are grouped, best first. Public, like artist
// pages; writing one needs an account.
export default function LyricsPage() {
  const { trackId } = useParams();
  const { page, loading, error, reload } = useLyricsPage(trackId);
  const { isLoggedIn, user } = useSelector((s) => s.auth);
  const currentUserId = user?.id ?? user?.user_id ?? null;
  const [openLine, setOpenLine] = useState(null);

  const byLine = useMemo(() => {
    const map = new Map();
    for (const a of page?.annotations ?? []) {
      if (!map.has(a.line_index)) map.set(a.line_index, []);
      map.get(a.line_index).push(a);
    }
    return map;
  }, [page]);

  if (loading && !page) return <main className={styles.page}><p className={styles.pickerMuted}>Loading lyrics…</p></main>;
  if (error) return <main className={styles.page}><p className={styles.pickerMuted}>{error}</p></main>;
  if (!page) return null;

  const lines = page.lines ?? [];
  const detached = page.detached ?? [];
  const groups = page.groups ?? [];

  return (
    <main className={styles.page}>
      <header className={styles.pageHead}>
        <img
          src={resolveImageUrl(page.album_image_url, "https://via.placeholder.com/96?text=♪")}
          alt=""
          className={styles.pageCover}
        />
        <div>
          <p className={styles.kicker}>{lines.length ? "Lyrics" : "Bar breakdowns"}</p>
          <h1 className={styles.pageTitle}>{page.title}</h1>
          <p className={styles.pageSub}>
            <Link to={`/artist/${page.artist_id}`}>{page.artist_name}</Link>
            {page.album_name ? ` · ${page.album_name}` : ""}
          </p>
        </div>
      </header>

      {lines.length === 0 ? (
        <section>
          <p className={styles.pageHint}>
            The artist hasn&rsquo;t added lyrics for this song, so fans quote the line they&rsquo;re breaking down.
          </p>
          {isLoggedIn ? (
            <div className={styles.formSection}>
              <BreakdownForm
                song={{ track_id: page.track_id, title: page.title, artist_name: page.artist_name, has_lyrics: false }}
                onPosted={reload}
              />
            </div>
          ) : (
            <p className={styles.pickerMuted}>
              <Link to="/login">Sign in</Link> to break down a bar.
            </p>
          )}
          {groups.length === 0 ? (
            <p className={styles.pickerMuted}>No breakdowns of this song yet.</p>
          ) : (
            groups.map((g) => (
              <div key={g.line_key} className={styles.lineGroup}>
                <blockquote className={styles.quote}>“{g.line_text}”</blockquote>
                {g.annotations.map((a) => (
                  <NoteItem
                    key={a.id}
                    note={a}
                    currentUserId={currentUserId}
                    onDelete={async (id) => {
                      await deleteAnnotation(id);
                      await reload();
                    }}
                  />
                ))}
              </div>
            ))
          )}
        </section>
      ) : (
        <>
          <p className={styles.pageHint}>
            {isLoggedIn ? "Tap a line to read or add notes." : "Tap a line to read fans’ notes."}
          </p>
          <ol className={styles.lyrics}>
            {lines.map((line, i) => {
              if (!isAnnotatable(line)) return <li key={i} className={styles.lineBreak} aria-hidden="true" />;
              const notes = byLine.get(i) ?? [];
              const open = openLine === i;
              return (
                <li key={i}>
                  <button
                    type="button"
                    className={`${styles.lyricLine} ${notes.length ? styles.lyricLineNoted : ""} ${open ? styles.lyricLineOpen : ""}`}
                    aria-expanded={open}
                    onClick={() => setOpenLine(open ? null : i)}
                  >
                    {line}
                    {notes.length > 0 && <span className={styles.noteCount}>{notes.length}</span>}
                  </button>
                  {open && (
                    <LineNotes
                      notes={notes}
                      currentUserId={currentUserId}
                      canWrite={isLoggedIn}
                      onWrite={async (body) => {
                        await annotateLine(page.track_id, i, body);
                        await reload();
                      }}
                      onDelete={async (id) => {
                        await deleteAnnotation(id);
                        await reload();
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}

      {lines.length > 0 && detached.length > 0 && (
        <section className={styles.detached}>
          <h2 className={styles.sectionTitle}>Notes on lines that changed</h2>
          <p className={styles.pageHint}>The artist edited or removed these lines since fans wrote about them.</p>
          {detached.map((a) => (
            <NoteItem key={a.id} note={a} currentUserId={currentUserId} quote />
          ))}
        </section>
      )}
    </main>
  );
}

function LineNotes({ notes, currentUserId, canWrite, onWrite, onDelete }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onWrite(body);
      setText("");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save your note.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.lineNotes}>
      {notes.length === 0 && <p className={styles.pickerMuted}>No notes on this line yet.</p>}
      {notes.map((a) => (
        <NoteItem key={a.id} note={a} currentUserId={currentUserId} onDelete={onDelete} />
      ))}
      {canWrite ? (
        <form onSubmit={submit} className={styles.noteForm}>
          <textarea
            className={styles.noteInput}
            placeholder="What's this line about?"
            value={text}
            maxLength={ANNOTATION_MAX_CHARS}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            aria-label="Your note on this line"
          />
          {error && <p className={styles.formError}>{error}</p>}
          <button type="submit" className={styles.primaryBtn} disabled={!text.trim() || saving}>
            {saving ? "Posting…" : "Post note"}
          </button>
          <span className={styles.pickerMuted}>Your note also goes to the feed as a #bars post.</span>
        </form>
      ) : (
        <p className={styles.pickerMuted}>
          <Link to="/login">Sign in</Link> to add a note.
        </p>
      )}
    </div>
  );
}

function NoteItem({ note, currentUserId, onDelete, quote = false }) {
  const mine = currentUserId && currentUserId === note.user_id;
  return (
    <article className={styles.noteItem}>
      {quote && <blockquote className={styles.quote}>“{note.line_text}”</blockquote>}
      <div className={styles.noteHead}>
        <span className={styles.noteUser}>@{note.username}</span>
        {note.is_artist && <span className={styles.artistChip}>✓ Artist&rsquo;s note</span>}
        {note.bar_of_week && (
          <Link to={`/bars/prompts/${note.prompt_id}`} className={styles.winnerChip}>
            🏆 Bar of the week
          </Link>
        )}
        <span className={styles.noteTime}>{formatRelativeTime(note.created_at)}</span>
      </div>
      <p className={styles.note}>{note.body}</p>
      <div className={styles.noteActions}>
        <UpvoteButton annotation={note} canVote={!!currentUserId && !mine} />
        {mine && onDelete && (
          <button type="button" className={styles.linkBtn} onClick={() => onDelete(note.id)}>
            Delete
          </button>
        )}
      </div>
    </article>
  );
}

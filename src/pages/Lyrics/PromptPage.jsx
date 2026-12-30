import React from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { usePrompt } from "../../hooks/useLyrics";
import { formatPromptTime } from "../../utils/lyricsApi";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import LyricAnnotationCard from "../../components/Lyrics/LyricAnnotationCard";
import BreakdownForm from "../../components/Lyrics/BreakdownForm";
import styles from "../../components/Lyrics/Lyrics.module.css";

// One Bar of the week: the prompt, a form to enter while it's open, and the
// entries, most upvotes first. When it closes the top entry wins.
export default function PromptPage() {
  const { promptId } = useParams();
  const { prompt, loading, error, reload } = usePrompt(promptId);
  const { isLoggedIn, user } = useSelector((s) => s.auth);
  const currentUserId = user?.id ?? user?.user_id ?? null;

  if (loading && !prompt) return <main className={styles.page}><p className={styles.pickerMuted}>Loading…</p></main>;
  if (error) return <main className={styles.page}><p className={styles.pickerMuted}>{error}</p></main>;
  if (!prompt) return null;

  const entries = prompt.entries ?? [];
  const mine = entries.filter((e) => e.user_id === currentUserId).length;

  return (
    <main className={styles.page}>
      <header className={styles.barsHead}>
        <p className={styles.kicker}>🎤 Bar of the week</p>
        <h1 className={styles.pageTitle}>{prompt.title}</h1>
        {prompt.body && <p className={styles.pageSub}>{prompt.body}</p>}
        <p className={styles.pageHint}>
          {prompt.open
            ? `Closes ${formatPromptTime(prompt.ends_at)}. The top-voted entry wins.`
            : prompt.decided_at
              ? prompt.winner_annotation_id
                ? "Closed. The winner is first below."
                : "Closed with no entries."
              : "Closed. The winner is picked shortly."}
        </p>
      </header>

      {prompt.open &&
        (isLoggedIn ? (
          mine >= 3 ? (
            <p className={styles.pickerMuted}>You&rsquo;ve entered 3 times, the most for one prompt. Vote on the others.</p>
          ) : (
            <section className={styles.formSection}>
              <h2 className={styles.sectionTitle}>Enter</h2>
              <BreakdownForm promptId={prompt.id} onPosted={reload} />
            </section>
          )
        ) : (
          <p className={styles.pickerMuted}>
            <Link to="/login">Sign in</Link> to enter or vote.
          </p>
        ))}

      <h2 className={styles.sectionTitle}>
        {entries.length} {entries.length === 1 ? "entry" : "entries"}
      </h2>
      {entries.length === 0 ? (
        <p className={styles.pickerMuted}>No entries yet.</p>
      ) : (
        <ol className={styles.entryList}>
          {entries.map((a) => (
            <li key={a.id}>
              <div className={styles.noteHead}>
                <span className={styles.noteUser}>@{a.username}</span>
                <span className={styles.noteTime}>{formatRelativeTime(a.created_at)}</span>
              </div>
              <LyricAnnotationCard annotation={a} currentUserId={currentUserId} />
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

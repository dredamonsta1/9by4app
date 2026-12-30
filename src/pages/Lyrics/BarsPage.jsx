import React from "react";
import { useSelector } from "react-redux";
import { usePrompts, useRecentBars } from "../../hooks/useLyrics";
import LyricAnnotationCard from "../../components/Lyrics/LyricAnnotationCard";
import BarPromptCard from "../../components/Lyrics/BarPromptCard";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import styles from "../../components/Lyrics/Lyrics.module.css";

// #bars: this week's Bar of the week, then the newest breakdowns on every
// song (Story 50).
export default function BarsPage() {
  const { items, loading, error } = useRecentBars(30);
  const { prompts } = usePrompts();
  const current = prompts.find((p) => p.open) ?? prompts[0];
  const user = useSelector((s) => s.auth.user);
  const currentUserId = user?.id ?? user?.user_id ?? null;

  return (
    <main className={styles.page}>
      <header className={styles.barsHead}>
        <h1 className={styles.pageTitle}>#bars</h1>
        <p className={styles.pageSub}>Fans and artists on the lines that hit.</p>
      </header>
      {current && (
        <div className={styles.formSection}>
          <BarPromptCard prompt={current} />
        </div>
      )}
      {loading ? (
        <p className={styles.pickerMuted}>Loading…</p>
      ) : error ? (
        <p className={styles.pickerMuted}>{error}</p>
      ) : items.length === 0 ? (
        <p className={styles.pickerMuted}>
          No breakdowns yet. Tap + and choose Bar breakdown to quote a line and say what it means.
        </p>
      ) : (
        <ul className={styles.barsList}>
          {items.map((a) => (
            <li key={a.id} className={styles.barsItem}>
              <div className={styles.noteHead}>
                <span className={styles.noteUser}>@{a.username}</span>
                <span className={styles.noteTime}>{formatRelativeTime(a.created_at)}</span>
              </div>
              <LyricAnnotationCard annotation={a} currentUserId={currentUserId} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

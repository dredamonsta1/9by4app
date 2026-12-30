import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { answerTrivia, fetchTriviaToday, percent } from "../../utils/triviaApi";
import styles from "./Trivia.module.css";

// Today's trivia, near the top of the feed (guests included). One tap
// answers it; then it shrinks to the result and the streak so it doesn't
// push the feed down. Nothing shows when there's no question today or the
// API is down: the feed matters more than the card.
export default function TriviaCard({ isLoggedIn }) {
  const [today, setToday] = useState(null);
  const [result, setResult] = useState(null);
  const [stats, setStats] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchTriviaToday()
      .then((data) => {
        if (cancelled) return;
        setToday(data);
        setResult(data.answered);
        setStats(data.stats);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn]);

  const q = today?.question;
  if (!q) return null;

  const answer = async (i) => {
    if (saving || result) return;
    setSaving(true);
    setError(null);
    try {
      const r = await answerTrivia(q.id, i);
      setResult(r);
      if (r.stats) setStats(r.stats);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save your answer. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!result) {
    return (
      <section className={styles.card} aria-label="Daily trivia">
        <div className={styles.head}>
          <span className={styles.kicker}>Daily trivia</span>
          {stats?.streak > 0 && <span className={styles.streak}>🔥 {stats.streak}</span>}
        </div>
        <p className={styles.prompt}>{q.prompt}</p>
        <div className={styles.choices}>
          {q.choices.map((c, i) => (
            <button key={i} type="button" className={styles.choice} onClick={() => answer(i)} disabled={saving}>
              {c}
            </button>
          ))}
        </div>
        {error && <p className={styles.error}>{error}</p>}
        <p className={styles.hint}>One answer, no changing it. New question at midnight ET.</p>
      </section>
    );
  }

  const { counts = [0, 0, 0, 0], total = 0 } = result.distribution ?? {};
  return (
    <section className={`${styles.card} ${styles.done}`} aria-label="Daily trivia">
      <div className={styles.head}>
        <span className={result.correct ? styles.right : styles.wrong}>
          {result.correct ? "✓ Right" : `✗ It was ${q.choices[result.answer_index]}`}
        </span>
        {stats ? (
          <span className={styles.streak}>
            🔥 {stats.streak}-day streak
          </span>
        ) : (
          !isLoggedIn && (
            <Link to="/signup" className={styles.signup}>
              Sign up to keep a streak
            </Link>
          )
        )}
      </div>
      {result.explanation && <p className={styles.explanation}>{result.explanation}</p>}
      {total > 0 && (
        <details className={styles.details}>
          <summary>How {total === 1 ? "1 fan" : `${total} fans`} answered</summary>
          <ul className={styles.bars}>
            {q.choices.map((c, i) => (
              <li key={i} className={i === result.answer_index ? styles.barRight : undefined}>
                <span className={styles.barLabel}>
                  {c}
                  {i === result.choice_index ? " (you)" : ""}
                </span>
                <span className={styles.barTrack}>
                  <span className={styles.barFill} style={{ width: `${percent(counts[i], total)}%` }} />
                </span>
                <span className={styles.barPct}>{percent(counts[i], total)}%</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

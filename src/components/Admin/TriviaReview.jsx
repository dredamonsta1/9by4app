// Daily trivia review (nineByFourApi #213). Questions are written 7 days
// ahead from catalogue facts. While auto-approve is off, a day's question
// only goes live once it's approved here; a day without one shows no
// trivia. Choices lock once anyone has answered.
import React, { useCallback, useEffect, useState } from "react";
import {
  fetchTriviaReview,
  formatTriviaDate,
  generateTrivia,
  percent,
  setTriviaAutoApprove,
  swapTriviaQuestion,
  updateTriviaQuestion,
} from "../../utils/triviaApi";
import styles from "./JobHealth.module.css";
import form from "./BarPrompts.module.css";
import own from "./TriviaReview.module.css";

export const KIND_LABEL = {
  which_first: "Which came first",
  release_year: "Release year",
  certification: "Certification",
};

export default function TriviaReview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmSwap, setConfirmSwap] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetchTriviaReview());
      setError(null);
    } catch {
      setError("Couldn't load trivia.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Runs an admin action, shows its error, and reloads. */
  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err.response?.data?.message || "That didn't work.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <p className={styles.note}>Loading trivia…</p>;
  const questions = data?.questions ?? [];
  const upcoming = questions.filter((q) => q.live_date >= data.today);
  const past = questions.filter((q) => q.live_date < data.today).reverse();
  const pending = upcoming.filter((q) => q.status === "pending");

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <label className={own.toggle}>
          <input
            type="checkbox"
            checked={!!data?.auto_approve}
            disabled={busy || !data}
            onChange={(e) => run(() => setTriviaAutoApprove(e.target.checked))}
          />
          Approve new questions automatically
        </label>
        <div className={own.actions}>
          {pending.length > 0 && (
            <button
              type="button"
              className={styles.refresh}
              disabled={busy}
              onClick={() => run(() => Promise.all(pending.map((q) => updateTriviaQuestion(q.id, { status: "approved" }))))}
            >
              Approve all {pending.length} pending
            </button>
          )}
          <button type="button" className={styles.refresh} disabled={busy} onClick={() => run(generateTrivia)}>
            Write missing days
          </button>
          <button type="button" className={styles.refresh} onClick={load} disabled={loading}>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
      </div>
      <p className={styles.note}>
        A day only shows trivia once its question is approved{data?.auto_approve ? " (new ones are approved automatically)" : ""}.
        Check the facts: they come from our catalogue.
      </p>
      {error && <p className={styles.alert}>{error}</p>}

      {upcoming.length === 0 ? (
        <p className={styles.note}>No questions written yet. Use “Write missing days”.</p>
      ) : (
        upcoming.map((q) =>
          editing === q.id ? (
            <EditQuestion
              key={q.id}
              question={q}
              busy={busy}
              onCancel={() => setEditing(null)}
              onSave={(changes) =>
                run(async () => {
                  await updateTriviaQuestion(q.id, changes);
                  setEditing(null);
                })
              }
            />
          ) : (
            <article key={q.id} className={styles.block} aria-label={`Trivia for ${q.live_date}`}>
              <div className={styles.blockHead}>
                <h3>
                  {formatTriviaDate(q.live_date)}
                  {q.live_date === data.today ? " · today" : ""}
                </h3>
                <span className={`${styles.badge} ${q.status === "approved" ? styles.ok : styles.warn}`}>
                  {q.status === "approved" ? "Approved" : "Waiting for approval"}
                </span>
                <span className={styles.sub}>{KIND_LABEL[q.kind] ?? q.kind}</span>
              </div>
              <QuestionBody q={q} />
              <div className={own.actions}>
                {q.status === "pending" ? (
                  <button type="button" className={styles.refresh} disabled={busy}
                    onClick={() => run(() => updateTriviaQuestion(q.id, { status: "approved" }))}>
                    Approve
                  </button>
                ) : (
                  <button type="button" className={styles.refresh} disabled={busy}
                    onClick={() => run(() => updateTriviaQuestion(q.id, { status: "pending" }))}>
                    Unapprove
                  </button>
                )}
                <button type="button" className={styles.refresh} disabled={busy} onClick={() => setEditing(q.id)}>
                  Edit
                </button>
                {q.answer_count === 0 && (
                  <button
                    type="button"
                    className={styles.refresh}
                    disabled={busy}
                    onClick={() => {
                      if (confirmSwap !== q.id) return setConfirmSwap(q.id);
                      setConfirmSwap(null);
                      return run(() => swapTriviaQuestion(q.id));
                    }}
                  >
                    {confirmSwap === q.id ? "Confirm swap" : "Swap for another"}
                  </button>
                )}
              </div>
            </article>
          )
        )
      )}

      {past.length > 0 && (
        <div className={styles.block}>
          <h3>Last 7 days</h3>
          <table className={styles.table} aria-label="Past trivia">
            <thead>
              <tr>
                <th>Day</th>
                <th>Question</th>
                <th>Answers</th>
                <th>Right</th>
              </tr>
            </thead>
            <tbody>
              {past.map((q) => (
                <tr key={q.id}>
                  <td>{formatTriviaDate(q.live_date)}</td>
                  <td>{q.prompt}{q.status !== "approved" && <div className={styles.sub}>Not shown (never approved)</div>}</td>
                  <td>{q.answer_count}</td>
                  <td>{q.answer_count ? `${percent(q.correct_count, q.answer_count)}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function QuestionBody({ q }) {
  return (
    <>
      <p className={own.prompt}>{q.prompt}</p>
      <ol className={own.choices}>
        {q.choices.map((c, i) => (
          <li key={i} className={i === q.answer_index ? own.answer : undefined}>
            {i === q.answer_index ? "✔ " : ""}
            {c}
          </li>
        ))}
      </ol>
      {q.explanation && <p className={styles.note}>{q.explanation}</p>}
      {q.answer_count > 0 && (
        <p className={styles.sub}>
          {q.answer_count} answered · {percent(q.correct_count, q.answer_count)}% right
        </p>
      )}
    </>
  );
}

function EditQuestion({ question, busy, onSave, onCancel }) {
  const locked = question.answer_count > 0;
  const [prompt, setPrompt] = useState(question.prompt);
  const [choices, setChoices] = useState(question.choices);
  const [answerIndex, setAnswerIndex] = useState(question.answer_index);
  const [explanation, setExplanation] = useState(question.explanation ?? "");

  const save = (e) => {
    e.preventDefault();
    const changes = { prompt: prompt.trim(), explanation: explanation.trim() || null };
    if (!locked) Object.assign(changes, { choices: choices.map((c) => c.trim()), answer_index: answerIndex });
    onSave(changes);
  };

  return (
    <form className={`${styles.block} ${form.form}`} onSubmit={save} aria-label={`Edit trivia for ${question.live_date}`}>
      <h3>Edit {formatTriviaDate(question.live_date)}</h3>
      <label className={form.field}>
        Question
        <input className={form.input} value={prompt} maxLength={300} onChange={(e) => setPrompt(e.target.value)} />
      </label>
      <fieldset className={own.fieldset} disabled={locked}>
        <legend className={form.field}>
          Choices (tick the right one){locked ? " · locked: people have answered" : ""}
        </legend>
        {choices.map((c, i) => (
          <div key={i} className={own.choiceRow}>
            <input
              type="radio"
              name={`answer-${question.id}`}
              checked={answerIndex === i}
              onChange={() => setAnswerIndex(i)}
              aria-label={`Choice ${i + 1} is right`}
            />
            <input
              className={form.input}
              value={c}
              maxLength={150}
              aria-label={`Choice ${i + 1}`}
              onChange={(e) => setChoices(choices.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </div>
        ))}
      </fieldset>
      <label className={form.field}>
        Explanation (shown after answering)
        <textarea className={form.input} rows={2} maxLength={600} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </label>
      <div className={own.actions}>
        <button type="submit" className={styles.refresh} disabled={busy || !prompt.trim() || choices.some((c) => !c.trim())}>
          Save
        </button>
        <button type="button" className={styles.refresh} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

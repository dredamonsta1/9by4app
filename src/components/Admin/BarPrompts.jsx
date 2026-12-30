// Bar of the week prompts (Story 50 feed activities). Write them ahead: each
// goes out as a feed post from the StanBox account at its start time (blank
// = now) and closes at the end of the next Sunday, New York time, unless an
// end is set. When it closes, the top-voted entry wins (API job, every 15
// minutes).
import React, { useState } from "react";
import { Link } from "react-router-dom";
import { usePrompts } from "../../hooks/useLyrics";
import { createPrompt, deletePrompt, formatPromptTime } from "../../utils/lyricsApi";
import styles from "./JobHealth.module.css";
import form from "./BarPrompts.module.css";

export const TITLE_MAX = 120;
export const BODY_MAX = 500;

/** A datetime-local value (the admin's own clock) as ISO, or undefined if blank. */
const toIso = (local) => (local ? new Date(local).toISOString() : undefined);

export function promptStatus(p, now = Date.now()) {
  if (!p.posted_at) return { label: "Scheduled", tone: styles.muted };
  if (new Date(p.ends_at).getTime() > now) return { label: "Live", tone: styles.ok };
  if (!p.decided_at) return { label: "Closing", tone: styles.warn };
  return { label: p.winner_annotation_id ? "Closed · winner picked" : "Closed · no entries", tone: styles.muted };
}

export default function BarPrompts() {
  const { prompts, loading, error, reload } = usePrompts({ scheduled: true });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      await createPrompt({ title: title.trim(), body: body.trim(), startsAt: toIso(startsAt), endsAt: toIso(endsAt) });
      setTitle("");
      setBody("");
      setStartsAt("");
      setEndsAt("");
      await reload();
    } catch (err) {
      setFormError(err.response?.data?.message || "Couldn't save the prompt.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (confirming !== id) return setConfirming(id);
    setConfirming(null);
    try {
      await deletePrompt(id);
      await reload();
    } catch (err) {
      setFormError(err.response?.data?.message || "Couldn't delete the prompt.");
    }
  };

  return (
    <div className={styles.wrap}>
      <form className={`${styles.block} ${form.form}`} onSubmit={submit}>
        <h3>New prompt</h3>
        <label className={form.field}>
          Prompt
          <input
            className={form.input}
            value={title}
            maxLength={TITLE_MAX}
            placeholder="Best opening line of 2026"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className={form.field}>
          Details (optional)
          <textarea
            className={form.input}
            value={body}
            maxLength={BODY_MAX}
            rows={2}
            placeholder="Any genre. Quote the bar and say why it opens the song right."
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className={form.row}>
          <label className={form.field}>
            Goes out (blank = now)
            <input type="datetime-local" className={form.input} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </label>
          <label className={form.field}>
            Closes (blank = Sunday 11:59 PM ET)
            <input type="datetime-local" className={form.input} value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </label>
        </div>
        {formError && <p className={styles.alert}>{formError}</p>}
        <button type="submit" className={styles.refresh} disabled={!title.trim() || saving}>
          {saving ? "Saving…" : startsAt ? "Schedule prompt" : "Post prompt now"}
        </button>
        <p className={styles.note}>Posted from the StanBox account. Fans get 3 entries each; the top-voted entry wins.</p>
      </form>

      <div className={styles.block}>
        <div className={styles.toolbar}>
          <h3>Prompts</h3>
          <button type="button" className={styles.refresh} onClick={reload} disabled={loading}>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>
        {error ? (
          <p className={styles.alert}>{error}</p>
        ) : prompts.length === 0 ? (
          <p className={styles.note}>{loading ? "Loading prompts…" : "No prompts yet."}</p>
        ) : (
          <table className={styles.table} aria-label="Bar of the week prompts">
            <thead>
              <tr>
                <th>Prompt</th>
                <th>Status</th>
                <th>Goes out</th>
                <th>Closes</th>
                <th>Entries</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {prompts.map((p) => {
                const status = promptStatus(p);
                return (
                  <tr key={p.id}>
                    <td>
                      <Link to={`/bars/prompts/${p.id}`}>{p.title}</Link>
                    </td>
                    <td>
                      <span className={`${styles.badge} ${status.tone}`}>{status.label}</span>
                    </td>
                    <td>{formatPromptTime(p.starts_at)}</td>
                    <td>{formatPromptTime(p.ends_at)}</td>
                    <td>{p.entry_count}</td>
                    <td>
                      <button type="button" className={styles.refresh} onClick={() => remove(p.id)}>
                        {confirming === p.id ? "Confirm delete" : "Delete"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

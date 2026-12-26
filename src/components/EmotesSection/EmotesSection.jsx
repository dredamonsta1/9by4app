import React, { useCallback, useEffect, useState } from "react";
import { MAX_EMOTES, EMOTE_ACCEPT, deleteEmote, fetchEmotes, uploadEmote } from "../../utils/emotes";
import styles from "./EmotesSection.module.css";

// Story 62b: a verified artist's custom emotes, in Artist settings. Fans with
// the artist in their Top 20 can send them in the artist's live rooms.

export default function EmotesSection({ artistId }) {
  const [emotes, setEmotes] = useState(null);
  const [code, setCode] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [inputKey, setInputKey] = useState(0);

  const load = useCallback(() => {
    fetchEmotes(artistId)
      .then(setEmotes)
      .catch(() => setError("Couldn't load your emotes."));
  }, [artistId]);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await uploadEmote(code, file);
      setEmotes((list) => [...(list || []), created]);
      setCode("");
      setFile(null);
      setInputKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (emote) => {
    if (!window.confirm(`Remove :${emote.code}:?`)) return;
    try {
      await deleteEmote(emote.emote_id);
      setEmotes((list) => list.filter((x) => x.emote_id !== emote.emote_id));
    } catch (err) {
      setError(err.message);
    }
  };

  const full = (emotes?.length ?? 0) >= MAX_EMOTES;

  return (
    <section className={styles.section} aria-labelledby="emotes-title">
      <h2 id="emotes-title" className={styles.title}>Your emotes</h2>
      <p className={styles.help}>
        Up to {MAX_EMOTES} small images your fans can send in your live rooms, in chat as{" "}
        <code>:code:</code> and as reactions. Only fans with you in their Top 20 can use them. PNG, WebP or GIF,
        square, up to 1 MB.
      </p>

      {emotes == null ? (
        <p className={styles.muted}>Loading…</p>
      ) : emotes.length === 0 ? (
        <p className={styles.muted}>No emotes yet.</p>
      ) : (
        <ul className={styles.grid} aria-label="Your emotes">
          {emotes.map((em) => (
            <li key={em.emote_id} className={styles.item}>
              <img src={em.image_url} alt="" className={styles.img} />
              <span className={styles.code}>:{em.code}:</span>
              <button type="button" className={styles.remove} onClick={() => remove(em)} aria-label={`Remove :${em.code}:`}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <form className={styles.form} onSubmit={add}>
          <input
            className={styles.input}
            type="text"
            placeholder="code, e.g. fire"
            aria-label="Emote code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            maxLength={22}
          />
          <input
            key={inputKey}
            type="file"
            accept={EMOTE_ACCEPT}
            aria-label="Emote image"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={styles.file}
          />
          <button type="submit" className={styles.add} disabled={busy || !code.trim() || !file}>
            {busy ? "Uploading…" : "Add emote"}
          </button>
        </form>
      )}
      {full && <p className={styles.muted}>You have {MAX_EMOTES} emotes. Remove one to add another.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}

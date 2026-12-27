import React, { useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../../utils/axiosInstance";
import { resolveImageUrl } from "../../utils/imageUrl";
import styles from "./GuestListBuilder.module.css";
import authStyles from "../../AuthLayout.module.css";
import stanboxLogo from "../../assets/stanbox-logo.svg";

// Story 48 round 2: once signup is invite-only, a visitor without an invite
// is told to go ahead and make their own list. They pick artists, confirm
// their email with the usual 6-digit code, and the list is saved: it becomes
// their Top 20 when their spot opens. They're quietly on Andre's secret
// waitlist; the page never says waitlist.

const GENRES = ["Hip Hop", "R&B", "Pop", "Rock", "Country", "Latin", "Drill", "Trap", "Reggae", "Dancehall"];
const MIN = 3;
const MAX = 20;

export default function GuestListBuilder() {
  const [step, setStep] = useState("pick"); // pick | email | code | saved
  const [picked, setPicked] = useState([]);
  const [results, setResults] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = async (params) => {
    setLoading(true);
    try {
      const res = await axiosInstance.get(`/artists?${new URLSearchParams({ limit: "24", ...params })}`);
      setResults(res.data?.artists ?? []);
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const pickedIds = new Set(picked.map((a) => a.artist_id));
  const toggle = (artist) => {
    setPicked((list) =>
      pickedIds.has(artist.artist_id)
        ? list.filter((a) => a.artist_id !== artist.artist_id)
        : list.length >= MAX
          ? list
          : [...list, artist]
    );
  };

  const sendCode = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await axiosInstance.post("/auth/send-code", { email: email.trim().toLowerCase() });
      setStep("code");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't send the code.");
    } finally {
      setBusy(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await axiosInstance.post("/guest-lists", {
        email: email.trim().toLowerCase(),
        code: code.trim(),
        artist_ids: picked.map((a) => a.artist_id),
      });
      setStep("saved");
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't save your list.");
    } finally {
      setBusy(false);
    }
  };

  if (step === "saved") {
    return (
      <div className={authStyles.authPage}>
        <div className={authStyles.authCard}>
          <img src={stanboxLogo} alt="StanBox" className={authStyles.authLogo} />
          <h1 className={authStyles.title}>Your list is saved</h1>
          <p className={authStyles.subtitle}>
            We'll let you know at {email.trim()} when your spot opens. Your Top 20 will be waiting.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Go ahead and make your own list</h1>
        <p className={styles.sub}>
          StanBox is invite-only right now. Pick the artists you stan; we'll save your Top 20 for when your spot opens.
          Have an invite? <Link to="/register">Use it here</Link>.
        </p>
      </header>

      {picked.length > 0 && (
        <ol className={styles.picked} aria-label="Your list">
          {picked.map((a) => (
            <li key={a.artist_id}>
              <button type="button" className={styles.pickedChip} onClick={() => toggle(a)} aria-label={`Remove ${a.artist_name}`}>
                {a.artist_name} ✕
              </button>
            </li>
          ))}
        </ol>
      )}

      {step === "pick" && (
        <>
          <div className={styles.genres} role="group" aria-label="Genres">
            {GENRES.map((g) => (
              <button key={g} type="button" className={styles.genre} onClick={() => load({ genre: g })}>
                {g}
              </button>
            ))}
          </div>
          <form
            className={styles.searchRow}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (search.trim()) load({ search: search.trim() });
            }}
          >
            <input
              type="search"
              className={styles.search}
              placeholder="Search for an artist"
              aria-label="Search for an artist"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className={styles.searchBtn}>Search</button>
          </form>
          {loading ? (
            <p className={styles.muted}>Loading…</p>
          ) : (
            <ul className={styles.grid}>
              {results.map((a) => {
                const on = pickedIds.has(a.artist_id);
                const img = resolveImageUrl(a.image_url, null);
                return (
                  <li key={a.artist_id}>
                    <button
                      type="button"
                      className={on ? styles.cardOn : styles.card}
                      aria-pressed={on}
                      onClick={() => toggle(a)}
                    >
                      {img ? <img src={img} alt="" className={styles.img} /> : <span className={styles.noImg} aria-hidden="true">{a.artist_name[0]}</span>}
                      <span className={styles.name}>{a.artist_name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className={styles.footer}>
            <span className={styles.muted}>
              {picked.length < MIN ? `Pick at least ${MIN - picked.length} more` : `${picked.length} of ${MAX}`}
            </span>
            <button type="button" className={styles.next} disabled={picked.length < MIN} onClick={() => setStep("email")}>
              Save my list
            </button>
          </div>
        </>
      )}

      {step === "email" && (
        <form className={styles.form} onSubmit={sendCode}>
          <label htmlFor="guest-email" className={styles.label}>Where should we tell you when your spot opens?</label>
          <input
            id="guest-email"
            type="email"
            className={styles.search}
            placeholder="email@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
          <button type="submit" className={styles.next} disabled={busy || !email.trim()}>
            {busy ? "Sending…" : "Send me a code"}
          </button>
        </form>
      )}

      {step === "code" && (
        <form className={styles.form} onSubmit={save}>
          <label htmlFor="guest-code" className={styles.label}>Enter the 6-digit code we sent to {email.trim()}</label>
          <input
            id="guest-code"
            className={styles.search}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <button type="submit" className={styles.next} disabled={busy || code.length !== 6}>
            {busy ? "Saving…" : "Save my list"}
          </button>
        </form>
      )}

      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}

// The admin view of GET /admin/job-health: is Gemini answering (Story 43),
// are the scheduled jobs still writing, and are the catalogue counts sane.
// The "Gemini is down" email points here.
import React, { useCallback, useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./JobHealth.module.css";

const LABEL = {
  ok: "OK",
  degraded: "Degraded",
  down: "Down",
  error: "Check failed",
  stale: "Stale",
  silent: "Never ran",
  high: "High",
  failing: "Failing",
  no_calls_yet: "No calls yet",
};

const TONE = {
  ok: styles.ok,
  degraded: styles.warn,
  stale: styles.warn,
  high: styles.warn,
  no_calls_yet: styles.muted,
  silent: styles.bad,
  down: styles.bad,
  failing: styles.bad,
  error: styles.bad,
};

const FEATURE = {
  moderation: "Moderation",
  fact_check: "Fact-check",
  playlists: "Playlists",
  music_personality: "Music Personality",
};

/** "just now", "12 min ago", "5.2 h ago", "3 days ago". */
export function ago(hours) {
  if (hours == null || !Number.isFinite(hours)) return "never";
  if (hours < 1 / 60) return "just now";
  if (hours < 1) return `${Math.round(hours * 60)} min ago`;
  if (hours < 48) return `${Math.round(hours * 10) / 10} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

const hoursSince = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 3_600_000 : null);

function Badge({ status }) {
  return <span className={`${styles.badge} ${TONE[status] ?? styles.muted}`}>{LABEL[status] ?? status}</span>;
}

function AiPanel({ ai }) {
  if (!ai) return null;
  return (
    <div className={styles.block}>
      <div className={styles.blockHead}>
        <h3>AI (Gemini)</h3>
        <Badge status={ai.status} />
      </div>
      {ai.breaker?.open && (
        <p className={styles.alert}>
          Calls are paused until {new Date(ai.breaker.open_until).toLocaleTimeString()}: {ai.breaker.reason}. If it
          says credits or billing, top up in Google AI Studio.
        </p>
      )}
      {ai.error && <p className={styles.alert}>Couldn't read AI health: {ai.error}</p>}
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Feature</th>
            <th>Status</th>
            <th>Last worked</th>
            <th>Last error</th>
          </tr>
        </thead>
        <tbody>
          {(ai.features ?? []).map((f) => (
            <tr key={f.name}>
              <td>{FEATURE[f.name] ?? f.name}</td>
              <td><Badge status={f.status} /></td>
              <td>{f.last_ok_at ? ago(hoursSince(f.last_ok_at)) : "never"}</td>
              <td className={styles.errorCell}>
                {f.last_error ? `${ago(hoursSince(f.last_error_at))}: ${f.last_error}` : "none"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.note}>
        {ai.unchecked_posts > 0
          ? `${ai.unchecked_posts} post${ai.unchecked_posts === 1 ? "" : "s"} waiting for a moderation check (they're live and get checked once Gemini answers).`
          : "No posts waiting for a moderation check."}
      </p>
    </div>
  );
}

export default function JobHealth() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/admin/job-health");
      setData(res.data);
    } catch {
      setError("Couldn't load job health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <p className={styles.note}>Checking jobs…</p>;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        {data && (
          <span className={styles.note}>
            Checked {new Date(data.checked_at).toLocaleTimeString()} ·{" "}
            <strong className={data.healthy ? styles.okText : styles.badText}>
              {data.healthy ? "All healthy" : "Needs a look"}
            </strong>
          </span>
        )}
        <button type="button" className={styles.refresh} onClick={load} disabled={loading}>
          {loading ? "Checking…" : "Refresh"}
        </button>
      </div>
      {error && <p className={styles.alert}>{error}</p>}
      {data && (
        <>
          <AiPanel ai={data.ai} />

          <div className={styles.block}>
            <h3>Scheduled jobs</h3>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Status</th>
                  <th>Last ran</th>
                  <th>Expected every</th>
                </tr>
              </thead>
              <tbody>
                {(data.jobs ?? []).map((j) => (
                  <tr key={j.name}>
                    <td>
                      {j.name}
                      <div className={styles.sub}>{j.command}</div>
                    </td>
                    <td><Badge status={j.status} /></td>
                    <td>{j.error ? <span className={styles.errorCell}>{j.error}</span> : ago(j.age_hours)}</td>
                    <td>{j.expected_hours >= 48 ? `${j.expected_hours / 24} days` : `${j.expected_hours} h`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {(data.data_freshness ?? []).length > 0 && (
            <div className={styles.block}>
              <h3>Data freshness</h3>
              <table className={styles.table}>
                <tbody>
                  {data.data_freshness.map((d) => (
                    <tr key={d.name}>
                      <td>
                        {d.name}
                        <div className={styles.sub}>{d.detail}</div>
                      </td>
                      <td><Badge status={d.status} /></td>
                      <td>{d.error ? <span className={styles.errorCell}>{d.error}</span> : ago(d.age_hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(data.data_quality ?? []).length > 0 && (
            <div className={styles.block}>
              <h3>Data quality</h3>
              <table className={styles.table}>
                <tbody>
                  {data.data_quality.map((q) => (
                    <tr key={q.name}>
                      <td>
                        {q.name}
                        <div className={styles.sub}>{q.detail}</div>
                      </td>
                      <td><Badge status={q.status} /></td>
                      <td>
                        {q.error ? (
                          <span className={styles.errorCell}>{q.error}</span>
                        ) : (
                          <>
                            {Number(q.value).toLocaleString()}
                            <div className={styles.sub}>alert above {Number(q.alert_above).toLocaleString()}</div>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

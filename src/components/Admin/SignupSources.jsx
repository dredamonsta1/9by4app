// The admin view of GET /admin/signup-sources: where accounts are signed up.
// The API reads the signup request's User-Agent (nineByFourApi #209), so
// "iPhone app" covers the App Store app and "Website" every browser,
// Safari on an iPhone included. Accounts from before 2026-12-30 are unknown.
import React, { useCallback, useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import { ago } from "./JobHealth";
import styles from "./JobHealth.module.css";

export const PLATFORM_LABEL = {
  ios: "iPhone app",
  web: "Website",
  other: "Other",
  unknown: "Before tracking",
};

const hoursSince = (iso) => (iso ? (Date.now() - new Date(iso).getTime()) / 3_600_000 : null);

export default function SignupSources() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/admin/signup-sources");
      setData(res.data);
    } catch {
      setError("Couldn't load signup sources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <p className={styles.note}>Loading signups…</p>;

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar}>
        <span className={styles.note}>Where accounts were created. Tracked since Dec 30, 2026.</span>
        <button type="button" className={styles.refresh} onClick={load} disabled={loading}>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>
      {error && <p className={styles.alert}>{error}</p>}
      {data && (
        <>
          <div className={styles.block}>
            <table className={styles.table} aria-label="Signups by platform">
              <thead>
                <tr>
                  <th>Platform</th>
                  <th>Last 7 days</th>
                  <th>Last 30 days</th>
                  <th>All time</th>
                </tr>
              </thead>
              <tbody>
                {data.totals.map((t) => (
                  <tr key={t.platform}>
                    <td>{PLATFORM_LABEL[t.platform] ?? t.platform}</td>
                    <td>{t.last_7d}</td>
                    <td>{t.last_30d}</td>
                    <td>{t.all_time}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.block}>
            <h3>Newest accounts</h3>
            {data.recent.length === 0 ? (
              <p className={styles.note}>No accounts yet.</p>
            ) : (
              <table className={styles.table} aria-label="Newest accounts">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Joined</th>
                    <th>Platform</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((u) => (
                    <tr key={u.user_id}>
                      <td>@{u.username}</td>
                      <td title={new Date(u.created_at).toLocaleString()}>{ago(hoursSince(u.created_at))}</td>
                      <td>{PLATFORM_LABEL[u.platform] ?? u.platform}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

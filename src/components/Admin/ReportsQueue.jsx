import React, { useCallback, useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import styles from "./ReportsQueue.module.css";

// What people reported with Report (posts, people, events…), newest first.
// The App Store notes promise these are looked at within 24 hours, so this
// sits at the top of the admin page with its count.

const TYPE_LABEL = {
  post: "Post",
  image_post: "Photo",
  music_post: "Music post",
  video_post: "Video",
  comment: "Comment",
  message: "Message",
  user: "Person",
  event: "Event",
};

const REASON_LABEL = (r) => r.replace(/_/g, " ");

export default function ReportsQueue({ onCountChange }) {
  const [status, setStatus] = useState("pending");
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [rowError, setRowError] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/admin/reports", { params: { status } });
      const list = res.data.reports ?? [];
      setReports(list);
      if (status === "pending") onCountChange?.(list.length);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load reports.");
    } finally {
      setLoading(false);
    }
  }, [status, onCountChange]);

  useEffect(() => {
    load();
  }, [load]);

  const decide = async (report, next) => {
    setBusy(report.report_id);
    setRowError((e) => ({ ...e, [report.report_id]: null }));
    try {
      await axiosInstance.patch(`/admin/reports/${report.report_id}`, { status: next });
      if (status === "pending") {
        setReports((prev) => {
          const left = prev.filter((r) => r.report_id !== report.report_id);
          onCountChange?.(left.length);
          return left;
        });
      } else {
        setReports((prev) => prev.map((r) => (r.report_id === report.report_id ? { ...r, status: next } : r)));
      }
    } catch (err) {
      setRowError((e) => ({ ...e, [report.report_id]: err.response?.data?.message || "Couldn't save." }));
    } finally {
      setBusy(null);
    }
  };

  // Taking an event down, then closing the report as acted on.
  const deleteEvent = async (report) => {
    setBusy(report.report_id);
    setRowError((e) => ({ ...e, [report.report_id]: null }));
    try {
      await axiosInstance.delete(`/events/${report.target_id}`);
    } catch (err) {
      // Already gone is fine: the report still gets closed.
      if (err.response?.status !== 404) {
        setRowError((e) => ({ ...e, [report.report_id]: err.response?.data?.message || "Couldn't delete the event." }));
        setBusy(null);
        return;
      }
    }
    setBusy(null);
    await decide(report, "actioned");
  };

  return (
    <div className={styles.queue}>
      <div className={styles.filters} role="group" aria-label="Which reports">
        {["pending", "all"].map((s) => (
          <button
            key={s}
            type="button"
            className={status === s ? styles.filterOn : styles.filter}
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
          >
            {s === "pending" ? "Waiting" : "All"}
          </button>
        ))}
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading ? (
        <p className={styles.muted}>Loading reports...</p>
      ) : reports.length === 0 ? (
        <p className={styles.muted}>{status === "pending" ? "Nothing waiting. 🎉" : "No reports yet."}</p>
      ) : (
        <ul className={styles.list}>
          {reports.map((r) => (
            <li key={r.report_id} className={styles.item} aria-label={`Report ${r.report_id}`}>
              <div className={styles.head}>
                <span className={styles.type}>{TYPE_LABEL[r.target_type] ?? r.target_type}</span>
                <span className={styles.reason}>{REASON_LABEL(r.reason)}</span>
                <span className={styles.muted}>{new Date(r.created_at).toLocaleString()}</span>
                {status !== "pending" && <span className={styles.status}>{r.status}</span>}
              </div>
              <p className={styles.preview}>
                {r.target_preview ?? (r.target_type === "user" ? `@${r.reported_username ?? "deleted account"}` : <em>Deleted</em>)}
              </p>
              {r.detail && <p className={styles.detail}>“{r.detail}”</p>}
              <p className={styles.muted}>
                Reported by @{r.reporter_username}
                {r.reported_username && r.target_type !== "user" ? ` · about @${r.reported_username}` : ""}
              </p>
              {r.status === "pending" && (
                <div className={styles.actions}>
                  {r.target_type === "event" && r.target_preview && (
                    <button type="button" className={styles.danger} disabled={busy === r.report_id} onClick={() => deleteEvent(r)}>
                      Delete event
                    </button>
                  )}
                  <button type="button" className={styles.primary} disabled={busy === r.report_id} onClick={() => decide(r, "actioned")}>
                    Dealt with
                  </button>
                  <button type="button" className={styles.secondary} disabled={busy === r.report_id} onClick={() => decide(r, "dismissed")}>
                    Dismiss
                  </button>
                </div>
              )}
              {rowError[r.report_id] && <p className={styles.error} role="alert">{rowError[r.report_id]}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

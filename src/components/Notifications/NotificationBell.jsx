import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  describe,
  fetchNotifications,
  fetchUnreadCount,
  markAllRead,
  shortAgo,
} from "../../utils/notificationsApi";
import { resolveImageUrl } from "../../utils/imageUrl";
import styles from "./Notifications.module.css";

export const POLL_MS = 60_000;

// The bell in the nav. Checks the unread count every minute while the tab
// is visible (and when you come back to it). Opening it loads the list and
// marks everything read; what was unread stays highlighted until it closes.
// A failed check just leaves the badge as it was.
export default function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [nextBefore, setNextBefore] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [loadingMore, setLoadingMore] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const navigate = useNavigate();

  const refreshCount = useCallback(() => {
    if (document.visibilityState === "hidden") return;
    fetchUnreadCount().then(setUnread).catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, POLL_MS);
    document.addEventListener("visibilitychange", refreshCount);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshCount);
    };
  }, [refreshCount]);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const page = await fetchNotifications();
      setItems(page.notifications);
      setNextBefore(page.next_before);
      setStatus("idle");
      if (page.unread_count > 0) {
        const after = await markAllRead().catch(() => null);
        setUnread(after ? after.unread_count : page.unread_count);
      } else {
        setUnread(0);
      }
    } catch {
      setStatus("error");
    }
  }, []);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    load();
  };

  const close = useCallback((refocus) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) close(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") close(true);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  const loadMore = async () => {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchNotifications(nextBefore);
      setItems((prev) => [...prev, ...page.notifications]);
      setNextBefore(page.next_before);
    } catch {
      // Keep what's shown; the button stays so they can try again.
    } finally {
      setLoadingMore(false);
    }
  };

  const go = (to) => {
    close(false);
    navigate(to);
  };

  const badge = unread > 99 ? "99+" : String(unread);
  const label = unread > 0 ? `Notifications, ${unread} unread` : "Notifications";

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.bell}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"
          />
        </svg>
        {unread > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div className={styles.panel} role="region" aria-label="Notifications">
          <div className={styles.panelHeader}>Notifications</div>
          {status === "loading" && <p className={styles.hint}>Loading…</p>}
          {status === "error" && (
            <div className={styles.hint}>
              <p>Couldn&rsquo;t load notifications.</p>
              <button type="button" className={styles.retry} onClick={load}>
                Try again
              </button>
            </div>
          )}
          {status === "idle" && items.length === 0 && (
            <p className={styles.hint}>
              Nothing yet. You&rsquo;ll see new followers, comments on your posts and Bar of the week wins here.
            </p>
          )}
          {status === "idle" && items.length > 0 && (
            <ul className={styles.list}>
              {items.map((n) => {
                const d = describe(n);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      className={`${styles.item} ${n.read_at ? "" : styles.unread}`}
                      onClick={() => go(d.to)}
                    >
                      <span className={styles.avatar} aria-hidden="true">
                        {n.kind === "bar_win" ? (
                          "🎤"
                        ) : n.actor_image ? (
                          <img src={resolveImageUrl(n.actor_image)} alt="" />
                        ) : (
                          (n.actor_username || "?").charAt(0).toUpperCase()
                        )}
                      </span>
                      <span className={styles.body}>
                        <span className={styles.text}>{d.text}</span>
                        {d.quote && <span className={styles.quote}>&ldquo;{d.quote}&rdquo;</span>}
                        <time className={styles.time} dateTime={n.created_at}>
                          {shortAgo(n.created_at)}
                        </time>
                      </span>
                      {!n.read_at && <span className={styles.srOnly}>(new)</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {status === "idle" && nextBefore && (
            <button type="button" className={styles.more} onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Show older"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

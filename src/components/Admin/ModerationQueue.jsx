// src/components/Admin/ModerationQueue.jsx
import React, { useState, useEffect } from "react";
import axiosInstance from "../../utils/axiosInstance";
import { resolveImageUrl } from "../../utils/imageUrl";
import styles from "./ModerationQueue.module.css";

// Text and photo posts are numbered separately, so a post is only
// identified by its type and id together.
const postKey = (post) => `${post.post_type ?? "text"}-${post.post_id}`;

const ModerationQueue = ({ onCountChange }) => {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);

  const fetchQueue = async () => {
    try {
      setLoading(true);
      // Photos only come back when asked for: their ids overlap text posts'.
      const res = await axiosInstance.get("/admin/moderation-queue", { params: { include: "image" } });
      setPosts(res.data);
      if (onCountChange) onCountChange(res.data.length);
    } catch (err) {
      console.error("Failed to fetch moderation queue", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  const handleAction = async (post, action) => {
    const key = postKey(post);
    setActionLoading(key);
    try {
      await axiosInstance.patch(`/admin/moderation-queue/${post.post_id}`, {
        action,
        post_type: post.post_type ?? "text",
      });
      setPosts((prev) => prev.filter((p) => postKey(p) !== key));
      if (onCountChange) onCountChange((c) => Math.max(0, c - 1));
    } catch (err) {
      console.error(`Failed to ${action} post`, err);
    } finally {
      setActionLoading(null);
    }
  };

  const truncate = (text, max = 200) =>
    text && text.length > max ? text.slice(0, max) + "…" : text;

  const formatTime = (ts) => {
    if (!ts) return "";
    const d = new Date(ts);
    return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  if (loading) return <p className={styles.loading}>Loading moderation queue...</p>;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span className={styles.count}>
          {posts.length === 0 ? "No flagged posts" : `${posts.length} flagged post${posts.length !== 1 ? "s" : ""}`}
        </span>
        <button onClick={fetchQueue} className={styles.refreshBtn}>
          Refresh
        </button>
      </div>

      {posts.length === 0 ? (
        <p className={styles.emptyState}>No flagged posts — all clear.</p>
      ) : (
        <div className={styles.postList}>
          {posts.map((post) => {
            const key = postKey(post);
            const busy = actionLoading === key;
            const isPhoto = post.post_type === "image";
            return (
              <div key={key} className={styles.postCard}>
                <div className={styles.postMeta}>
                  <span className={styles.username}>{post.username}</span>
                  {isPhoto && <span className={styles.typeTag}>Photo</span>}
                  <span className={styles.timestamp}>{formatTime(post.created_at)}</span>
                </div>
                {isPhoto && post.image_url && (
                  <a href={resolveImageUrl(post.image_url)} target="_blank" rel="noopener noreferrer">
                    <img
                      src={resolveImageUrl(post.image_url)}
                      alt={`Photo posted by ${post.username}`}
                      className={styles.photo}
                      loading="lazy"
                    />
                  </a>
                )}
                {post.content && <p className={styles.postContent}>{truncate(post.content)}</p>}
                {post.moderation_reason && (
                  <p className={styles.flagReason}>
                    <span className={styles.flagLabel}>Flag reason:</span> {post.moderation_reason}
                  </p>
                )}
                <div className={styles.actions}>
                  <button
                    className={styles.approveBtn}
                    disabled={busy}
                    onClick={() => handleAction(post, "approve")}
                  >
                    {busy ? "..." : "Approve"}
                  </button>
                  <button
                    className={styles.removeBtn}
                    disabled={busy}
                    onClick={() => handleAction(post, "remove")}
                  >
                    {busy ? "..." : "Remove"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ModerationQueue;

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { errorText, fetchGroupMessages, markGroupRead, sendGroupMessage } from "../../utils/groupsApi";
import MessageInput from "./MessageInput";
import SharePicker from "./SharePicker";
import styles from "./MessagesPanel.module.css";

export const CHAT_POLL_MS = 5000;

/** An album or artist someone shared, linking to the artist. */
export const ShareCard = ({ share }) => (
  <Link to={`/artist/${share.artist_id}`} className={styles.shareCard}>
    {share.image_url ? (
      <img src={share.image_url} alt="" className={styles.shareImage} />
    ) : (
      <span className={styles.shareImage} aria-hidden="true" />
    )}
    <span className={styles.shareText}>
      <span className={styles.shareTitle}>{share.title}</span>
      {share.subtitle && <span className={styles.shareSubtitle}>{share.subtitle}</span>}
    </span>
  </Link>
);

const GroupMessage = ({ message, isOwn }) => {
  if (message.kind === "system") {
    return <p className={styles.systemLine}>{message.content}</p>;
  }
  const time = new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return (
    <div className={`${styles.bubble} ${isOwn ? styles.bubbleSent : styles.bubbleReceived}`}>
      {!isOwn && <span className={styles.bubbleSender}>{message.sender_username || "Someone"}</span>}
      {message.content && <p className={styles.bubbleContent}>{message.content}</p>}
      {message.share && <ShareCard share={message.share} />}
      <span className={styles.bubbleTime}>{time}</span>
    </div>
  );
};

/** One group's chat: checks for new messages every 5 seconds while open. */
const GroupChat = ({ group, userId, onBack, onDetails, onRead }) => {
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sendError, setSendError] = useState(null);
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const listRef = useRef(null);
  const lastId = messages.length ? messages[messages.length - 1].id : 0;

  // Newest page; keeps older pages already loaded.
  const loadLatest = useCallback(async () => {
    try {
      const page = await fetchGroupMessages(group.id);
      setMessages((prev) => {
        const fresh = new Map(page.messages.map((m) => [m.id, m]));
        const older = prev.filter((m) => m.id < (page.messages[0]?.id ?? Infinity) && !fresh.has(m.id));
        return [...older, ...page.messages];
      });
      setHasMore((prev) => prev || page.has_more);
      setError(null);
    } catch (err) {
      setError(errorText(err, "Couldn't load messages."));
    } finally {
      setLoading(false);
    }
  }, [group.id]);

  useEffect(() => {
    setMessages([]);
    setHasMore(false);
    setLoading(true);
    loadLatest();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") loadLatest();
    }, CHAT_POLL_MS);
    return () => clearInterval(id);
  }, [loadLatest]);

  // Reading what's on screen: mark read whenever something new arrives.
  useEffect(() => {
    if (!lastId) return;
    markGroupRead(group.id).then(onRead, () => {});
  }, [group.id, lastId, onRead]);

  // Scroll the message box (not the page: scrollIntoView moved the whole
  // profile) to the newest message, including when the share picker closes.
  useEffect(() => {
    const box = listRef.current;
    if (box && !picking) box.scrollTop = box.scrollHeight;
  }, [lastId, picking]);

  const loadOlder = async () => {
    if (!messages.length) return;
    try {
      const page = await fetchGroupMessages(group.id, messages[0].id);
      setMessages((prev) => [...page.messages.filter((m) => !prev.some((p) => p.id === m.id)), ...prev]);
      setHasMore(page.has_more);
    } catch {
      /* the button stays; try again */
    }
  };

  const send = async (content, share) => {
    setSendError(null);
    try {
      const m = await sendGroupMessage(group.id, content, share);
      setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
      return true;
    } catch (err) {
      setSendError(errorText(err, "Couldn't send. Try again."));
      return false;
    }
  };

  // A card on its own; anything to say about it goes in a normal message.
  const share = async ({ type, id }) => {
    setSharing(true);
    const ok = await send("", { type, id });
    setSharing(false);
    if (ok) setPicking(false);
  };

  return (
    <div className={styles.chatView}>
      <div className={styles.chatHeader}>
        <button className={styles.backButton} onClick={onBack}>
          Back
        </button>
        <span className={styles.chatUsername}>{group.name}</span>
        <button className={styles.detailsButton} onClick={onDetails}>
          Details
        </button>
      </div>

      {picking ? (
        <SharePicker onPick={share} onClose={() => setPicking(false)} sending={sharing} />
      ) : (
      <div className={styles.chatMessages} ref={listRef}>
        {hasMore && (
          <button className={styles.loadOlderBtn} onClick={loadOlder}>
            Load older messages
          </button>
        )}
        {loading && <p className={styles.emptyState}>Loading…</p>}
        {!loading && error && !messages.length && <p className={styles.emptyState}>{error}</p>}
        {messages.map((m) => (
          <GroupMessage key={m.id} message={m} isOwn={m.sender_id === userId} />
        ))}
      </div>
      )}

      {sendError && (
        <p className={styles.formError} role="alert">
          {sendError}
        </p>
      )}
      <div className={styles.composeRow}>
        <button
          type="button"
          className={styles.shareToggle}
          onClick={() => setPicking((p) => !p)}
          aria-label="Share music"
          aria-pressed={picking}
          title="Share an artist or album"
        >
          ♪
        </button>
        <MessageInput onSend={(text) => send(text)} />
      </div>
    </div>
  );
};

export default GroupChat;

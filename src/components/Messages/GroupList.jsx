import React from "react";
import { shortAgo } from "../../utils/notificationsApi";
import { memberLine, previewLine } from "../../utils/groupsApi";
import styles from "./MessagesPanel.module.css";

const GroupList = ({ groups, loaded, error, onOpen, onNew }) => (
  <div className={styles.conversationList}>
    <button className={styles.newGroupBtn} onClick={onNew}>
      + New group
    </button>
    {!loaded && <p className={styles.emptyState}>Loading…</p>}
    {loaded && error && !groups.length && <p className={styles.emptyState}>Couldn't load your groups.</p>}
    {loaded && !error && !groups.length && (
      <p className={styles.emptyState}>
        No groups yet. Start one with people you follow who follow you back.
      </p>
    )}
    {groups.map((g) => (
      <button
        key={g.id}
        className={styles.conversationItem}
        onClick={() => onOpen(g.id)}
        aria-label={`${g.name}${g.unread_count ? `, ${g.unread_count} unread` : ""}`}
      >
        <div className={styles.convAvatar} aria-hidden="true">
          {g.name[0]?.toUpperCase() || "#"}
        </div>
        <div className={styles.convInfo}>
          <div className={styles.convHeader}>
            <span className={styles.convUsername}>
              {g.name}
              {g.muted && <span className={styles.mutedTag}> · muted</span>}
            </span>
            <span className={styles.convTime}>{g.last_message_at ? shortAgo(g.last_message_at) : ""}</span>
          </div>
          <p className={styles.convPreview}>{previewLine(g)}</p>
          <p className={styles.convMembers}>{memberLine(g)}</p>
        </div>
        {g.unread_count > 0 && <span className={styles.unreadBadge}>{g.unread_count}</span>}
      </button>
    ))}
  </div>
);

export default GroupList;

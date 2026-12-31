import React, { useCallback, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { setActiveConversation } from "../../redux/messagesSlice";
import useMessages from "../../hooks/useMessages";
import useGroups from "../../hooks/useGroups";
import ConversationList from "./ConversationList";
import ChatView from "./ChatView";
import GroupList from "./GroupList";
import NewGroup from "./NewGroup";
import GroupChat from "./GroupChat";
import GroupDetails from "./GroupDetails";
import styles from "./MessagesPanel.module.css";

/** Direct messages and group chats, with one unread badge for both. */
const MessagesPanel = () => {
  const dispatch = useDispatch();
  const userId = useSelector((state) => state.auth.user?.id);
  const { conversations, activeConversationId, totalUnreadCount } = useMessages();
  const { groups, loaded, error, unread: groupUnread, refresh } = useGroups();
  const [tab, setTab] = useState("direct");
  // Groups tab: { mode: "list" | "new" | "chat" | "details", id }
  const [view, setView] = useState({ mode: "list" });

  // A "Message" button elsewhere opens a direct chat: show it.
  const showingDirect = tab === "direct" || Boolean(activeConversationId);
  const openGroup = groups.find((g) => g.id === view.id);
  const total = totalUnreadCount + groupUnread;

  const pickTab = (next) => {
    if (next === "groups") dispatch(setActiveConversation(null));
    setTab(next);
  };

  const onRead = useCallback(() => refresh(), [refresh]);

  const groupsBody = () => {
    if (view.mode === "new") {
      return (
        <NewGroup
          userId={userId}
          onCancel={() => setView({ mode: "list" })}
          onCreated={(g) => {
            refresh();
            setView({ mode: "chat", id: g.id, name: g.name });
          }}
        />
      );
    }
    if (view.mode === "details") {
      return (
        <GroupDetails
          groupId={view.id}
          userId={userId}
          onBack={() => setView({ mode: "chat", id: view.id })}
          onChanged={refresh}
          onLeft={() => {
            refresh();
            setView({ mode: "list" });
          }}
        />
      );
    }
    if (view.mode === "chat") {
      const group = openGroup || { id: view.id, name: view.name || "Group" };
      return (
        <GroupChat
          group={group}
          userId={userId}
          onBack={() => setView({ mode: "list" })}
          onDetails={() => setView({ mode: "details", id: view.id })}
          onRead={onRead}
        />
      );
    }
    return (
      <GroupList
        groups={groups}
        loaded={loaded}
        error={error}
        onOpen={(id) => setView({ mode: "chat", id })}
        onNew={() => setView({ mode: "new" })}
      />
    );
  };

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>
          Messages
          {total > 0 && <span className={styles.headerBadge}>{total}</span>}
        </h2>
        <div className={styles.tabs} role="tablist" aria-label="Messages">
          <button
            role="tab"
            aria-selected={showingDirect}
            className={`${styles.tab} ${showingDirect ? styles.tabActive : ""}`}
            onClick={() => pickTab("direct")}
          >
            Direct{totalUnreadCount > 0 ? ` (${totalUnreadCount})` : ""}
          </button>
          <button
            role="tab"
            aria-selected={!showingDirect}
            className={`${styles.tab} ${!showingDirect ? styles.tabActive : ""}`}
            onClick={() => pickTab("groups")}
          >
            Groups{groupUnread > 0 ? ` (${groupUnread})` : ""}
          </button>
        </div>
      </div>

      <div className={styles.panelBody}>
        {showingDirect ? (
          activeConversationId ? (
            <ChatView conversationId={activeConversationId} onBack={() => dispatch(setActiveConversation(null))} />
          ) : (
            <ConversationList
              conversations={conversations}
              activeConversationId={activeConversationId}
              onSelectConversation={(id) => dispatch(setActiveConversation(id))}
            />
          )
        ) : (
          groupsBody()
        )}
      </div>
    </div>
  );
};

export default MessagesPanel;

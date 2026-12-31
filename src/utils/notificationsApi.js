import axiosInstance from "./axiosInstance";

// Notifications (nineByFourApi #214): follows, comments on your posts, and
// Bar of the week wins. Never for yourself or across a block.

export const fetchUnreadCount = async () =>
  (await axiosInstance.get("/notifications/unread-count")).data.unread_count;

/** A page, newest first: { notifications, unread_count, next_before }. */
export const fetchNotifications = async (before) =>
  (await axiosInstance.get("/notifications", { params: before ? { before } : {} })).data;

/** Marks all of yours read. */
export const markAllRead = async () => (await axiosInstance.post("/notifications/read", {})).data;

/** "just now", "5m", "3h", "2d", then a date. */
export function shortAgo(iso, now = Date.now()) {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(mins) || mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h`;
  if (mins < 7 * 24 * 60) return `${Math.floor(mins / 1440)}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Where a notification leads, and what it says. */
export function describe(n) {
  const who = n.actor_username ? `@${n.actor_username}` : "Someone";
  switch (n.kind) {
    case "follow":
      return { to: n.actor_id ? `/profile/${n.actor_id}` : "/profile", text: `${who} followed you` };
    case "comment":
      return {
        to: "/profile",
        text: `${who} commented on your post`,
        quote: n.comment_preview || null,
      };
    case "bar_win":
      return {
        to: n.prompt_id ? `/bars/prompts/${n.prompt_id}` : "/bars",
        text: "Your breakdown won Bar of the week",
        quote: n.prompt_title || null,
      };
    default:
      return { to: "/", text: "New activity" };
  }
}

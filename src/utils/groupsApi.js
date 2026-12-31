import axiosInstance from "./axiosInstance";

// Group chats (nineByFourApi #216): named chats of up to 10 people you follow
// who follow you back. The creator owns the group.

export const MAX_MEMBERS = 10;
export const NAME_MAX = 50;
export const CONTENT_MAX = 2000;

/** Your groups, newest activity first. */
export const fetchGroups = async () => (await axiosInstance.get("/groups")).data.groups;

export const fetchGroupUnread = async () => (await axiosInstance.get("/groups/unread-count")).data.count;

/** { id, name, owner_id, muted, members } */
export const fetchGroup = async (id) => (await axiosInstance.get(`/groups/${id}`)).data;

export const createGroup = async (name, userIds) =>
  (await axiosInstance.post("/groups", { name, user_ids: userIds })).data;

export const renameGroup = async (id, name) => (await axiosInstance.patch(`/groups/${id}`, { name })).data;

export const addMembers = async (id, userIds) =>
  (await axiosInstance.post(`/groups/${id}/members`, { user_ids: userIds })).data;

/** Leave (your own id) or remove someone (owner). */
export const removeMember = async (id, userId) =>
  (await axiosInstance.delete(`/groups/${id}/members/${userId}`)).data;

export const setMuted = async (id, muted) => (await axiosInstance.patch(`/groups/${id}/mute`, { muted })).data;

/** A page, oldest first: { messages, has_more }. */
export const fetchGroupMessages = async (id, before) =>
  (await axiosInstance.get(`/groups/${id}/messages`, { params: before ? { before } : {} })).data;

/** `share` is optional: { type: "album" | "artist", id } adds a card. */
export const sendGroupMessage = async (id, content, share) =>
  (
    await axiosInstance.post(
      `/groups/${id}/messages`,
      share ? { content, share_type: share.type, share_id: share.id } : { content }
    )
  ).data;

/** Artists matching a name, best match first (the navbar's search). */
export const searchArtists = async (q) =>
  (await axiosInstance.get("/artists", { params: { search: q, limit: 8 } })).data.artists;

/** An artist's albums, newest first. */
export const fetchArtistAlbums = async (artistId) =>
  (await axiosInstance.get(`/artists/${artistId}`)).data.artist?.albums || [];

export const markGroupRead = async (id) => (await axiosInstance.post(`/groups/${id}/read`)).data;

/** People you follow who follow you back: the only ones you can add. */
export async function fetchMutuals(userId) {
  const [following, followers] = await Promise.all([
    axiosInstance.get(`/users/${userId}/following`),
    axiosInstance.get(`/users/${userId}/followers`),
  ]);
  const back = new Set(followers.data.map((u) => u.user_id));
  return following.data
    .filter((u) => back.has(u.user_id))
    .sort((a, b) => a.username.localeCompare(b.username));
}

/** The server's reason, or a fallback. */
export const errorText = (err, fallback) => err?.response?.data?.message || fallback;

/** "fanone, fantwo and 3 others" from the list's preview members. */
export function memberLine(group) {
  const names = (group.preview_members || []).map((m) => m.username);
  const others = (group.member_count || 0) - 1 - names.length;
  if (others > 0) return `${names.join(", ")} and ${others} other${others === 1 ? "" : "s"}`;
  if (names.length <= 1) return names.join("") || "Just you";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What the list shows under the group name. */
export function previewLine(group) {
  if (!group.last_kind) return "No messages yet";
  if (group.last_kind === "system") return group.last_message;
  const text = group.last_message || "shared something";
  const line = group.last_sender_username ? `${group.last_sender_username}: ${text}` : text;
  return line.length > 48 ? `${line.slice(0, 47)}…` : line;
}

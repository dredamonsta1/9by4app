import axiosInstance from "./axiosInstance";

// Story 50: bar breakdowns (#bars). Fans quote one line of a song and say
// what it means; each breakdown is also a #bars post in the feed. Full
// lyrics exist only where the song's own artist added them: there the fan
// taps the line. On any other song they type it, 2 lines and 150 characters
// at most (a quote, never the lyrics).

export const ANNOTATION_MAX_CHARS = 1000;
export const QUOTE_MAX_CHARS = 150;
export const QUOTE_MAX_LINES = 2;
export const LYRICS_MAX_CHARS = 20000;

export const isAnnotatable = (line) => typeof line === "string" && line.trim().length > 0;

/** Any of an artist's songs (lyrics or not), title filtered by q. */
export const fetchArtistSongs = async (artistId, q = "") =>
  (await axiosInstance.get("/lyrics/songs", { params: q ? { artist_id: artistId, q } : { artist_id: artistId } }))
    .data ?? [];

/** Artists by name, for the song picker (the same search as the nav bar). */
export const searchArtistsByName = async (q, limit = 8) =>
  (await axiosInstance.get("/artists", { params: { page: 1, limit, search: q } })).data?.artists ?? [];

/**
 * The quote check the server makes, for the form: null when fine, else
 * the reason.
 */
export const quoteProblem = (text) => {
  const lines = (text ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return "Type the line you're breaking down.";
  if (lines.length > QUOTE_MAX_LINES) return `Quote at most ${QUOTE_MAX_LINES} lines.`;
  if (lines.join("\n").replace(/[ \t]+/g, " ").length > QUOTE_MAX_CHARS) {
    return `Quote at most ${QUOTE_MAX_CHARS} characters.`;
  }
  return null;
};

export const fetchLyricsPage = async (trackId) =>
  (await axiosInstance.get(`/lyrics/tracks/${trackId}`)).data;

export const fetchRecentBars = async (limit = 30) =>
  (await axiosInstance.get("/lyrics/annotations", { params: { limit } })).data ?? [];

export const annotateLine = async (trackId, lineIndex, body) =>
  (
    await axiosInstance.post(`/lyrics/tracks/${trackId}/annotations`, {
      line_index: lineIndex,
      body,
    })
  ).data;

/**
 * A breakdown: `lineIndex` on a song with lyrics, otherwise `lineText`.
 * `promptId` enters it in a Bar of the week.
 */
export const postBreakdown = async (trackId, { lineIndex = null, lineText = null, body, promptId = null }) => {
  const payload = { body };
  if (lineIndex !== null) payload.line_index = lineIndex;
  else payload.line_text = lineText;
  if (promptId) payload.prompt_id = promptId;
  return (await axiosInstance.post(`/lyrics/tracks/${trackId}/annotations`, payload)).data;
};

// ---- Bar of the week ----

export const fetchPrompts = async ({ scheduled = false } = {}) =>
  (await axiosInstance.get("/lyrics/prompts", { params: scheduled ? { include: "scheduled" } : {} })).data ?? [];

export const fetchPrompt = async (id) => (await axiosInstance.get(`/lyrics/prompts/${id}`)).data;

export const createPrompt = async ({ title, body, startsAt, endsAt }) =>
  (
    await axiosInstance.post("/lyrics/prompts", {
      title,
      ...(body ? { body } : {}),
      ...(startsAt ? { starts_at: startsAt } : {}),
      ...(endsAt ? { ends_at: endsAt } : {}),
    })
  ).data;

export const deletePrompt = (id) => axiosInstance.delete(`/lyrics/prompts/${id}`);

/** "Sun, Jan 3, 11:59 PM ET": prompts run on New York time. */
export const formatPromptTime = (iso) =>
  iso
    ? `${new Date(iso).toLocaleString("en-US", {
        timeZone: "America/New_York",
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })} ET`
    : "";

/** Returns { id, voted, vote_count }. */
export const setAnnotationVote = async (id, voted) =>
  (
    await (voted
      ? axiosInstance.post(`/lyrics/annotations/${id}/vote`)
      : axiosInstance.delete(`/lyrics/annotations/${id}/vote`))
  ).data;

export const deleteAnnotation = (id) => axiosInstance.delete(`/lyrics/annotations/${id}`);

export const saveTrackLyrics = async (trackId, lyrics, rightsConfirmed) =>
  (
    await axiosInstance.put(`/artists/me/tracks/${trackId}/lyrics`, {
      lyrics,
      rights_confirmed: rightsConfirmed,
    })
  ).data?.track;

/** A feed post's lyric_* fields in the same shape as the lyrics page's annotations. */
export const annotationFromFeedPost = (post) => ({
  id: post.lyric_annotation_id,
  track_id: post.lyric_track_id,
  user_id: post.user_id,
  username: post.username,
  line_text: post.lyric_line_text,
  body: post.lyric_body,
  track_title: post.lyric_track_title,
  album_image_url: post.lyric_album_image_url,
  artist_id: post.lyric_artist_id,
  artist_name: post.lyric_artist_name,
  is_artist: !!post.lyric_is_artist,
  vote_count: post.lyric_vote_count ?? 0,
  voted: !!post.lyric_voted,
  prompt_id: post.lyric_prompt_id ?? null,
  bar_of_week: !!post.lyric_bar_of_week,
  created_at: post.created_at,
});

import axiosInstance from "./axiosInstance";

// Story 50: lyric annotations (#bars). Lyrics exist only where the song's own
// artist added them; fans annotate one line at a time, and each annotation is
// also a #bars post in the feed.

export const BARS_TAG = "#bars";
const BARS_RE = /(^|\s)#bars(?=\s|$|[.,!?])/i;

export const hasBarsTag = (text) => BARS_RE.test(text ?? "");

/** The note without the tag: the server adds `#bars “line” —` itself. */
export const stripBarsTag = (text) =>
  (text ?? "").replace(/(^|\s)#bars(?=\s|$|[.,!?])/gi, "$1").replace(/\s+/g, " ").trim();

export const ANNOTATION_MAX_CHARS = 1000;
export const LYRICS_MAX_CHARS = 20000;

export const isAnnotatable = (line) => typeof line === "string" && line.trim().length > 0;

export const fetchLyricSongs = async (q = "") =>
  (await axiosInstance.get("/lyrics/songs", { params: q ? { q } : {} })).data ?? [];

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
  created_at: post.created_at,
});

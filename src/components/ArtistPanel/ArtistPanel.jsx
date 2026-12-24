import React, { useCallback, useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import axiosInstance from "../../utils/axiosInstance";
import { resolveImageUrl } from "../../utils/imageUrl";
import {
  addArtistToProfileList,
  reorderProfileList,
  fetchProfileList,
} from "../../redux/actions/profileListActions";
import { fetchArtists, fetchMoreArtists } from "../../redux/actions/artistActions";
import { setQueue } from "../../redux/playerSlice";
import AlbumPreviewButton from "../AlbumPreviewButton/AlbumPreviewButton";
import StanboxPreviewButton from "../StanboxPreviewButton/StanboxPreviewButton";
import AlbumSongList from "../AlbumSongList/AlbumSongList";
import { useSimilarArtists } from "../../hooks/useSimilarArtists";
import ReleaseTypeBadge from "../ReleaseTypeBadge/ReleaseTypeBadge";
import { releaseTypeBadge } from "../../utils/releaseType";
import AlbumBuyButton from "../AlbumBuyButton/AlbumBuyButton";
import ClaimArtistModal from "../ClaimArtistModal/ClaimArtistModal";
import FiltersBar from "../FiltersBar/FiltersBar";
import LandingRankings from "../LandingRankings/LandingRankings";
import PicksSpotlight from "../PicksSpotlight/PicksSpotlight";
import NewMusicSection from "../NewMusicSection/NewMusicSection";
import StickyCtaBar from "../StickyCtaBar/StickyCtaBar";
import TrendingShelf from "../TrendingShelf/TrendingShelf";
import UploadModal from "../UploadModal/UploadModal";
import FeedComposerBar from "../FeedComposerBar/FeedComposerBar";
import EventCreator from "../EventCreator/EventCreator";
import GuestAddPrompt from "../GuestAddPrompt/GuestAddPrompt";
import {
  FavoriteAlbumStar,
  AlbumSongPicker,
} from "../FavoritesPicker/FavoritesPicker";
import { toast } from "react-toastify";
import styles from "./ArtistPanel.module.css";
import ModerationMenu from "../Moderation/ModerationMenu";
import { showPublicCount } from "../../utils/publicCounts";
import { postTargetType } from "../Moderation/reportReasons";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import LyricAnnotationCard from "../Lyrics/LyricAnnotationCard";
import { annotationFromFeedPost } from "../../utils/lyricsApi";
import AlbumDropPost from "../Feed/AlbumDropPost";
import NewReleasesStrip from "../Feed/NewReleasesStrip";

const FEED_PARAMS = { include: "album" };

const ordinal = (n) => {
  const s = ["TH", "ST", "ND", "RD"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const formatMSS = (sec) => {
  if (typeof sec !== "number" || !isFinite(sec) || sec < 0) return "0:00";
  const s = Math.floor(sec);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
};

// A single feed post — handles its own comment expand/collapse state,
// comment list, submit, delete. Also renders Verified / Disputed
// verdict badges from the fact-checker agent and the source link for
// agent posts. Ports the feature set the old standalone Feed.jsx had
// (which got orphaned when the Feed surface moved into ArtistPanel).
const AGENT_BADGE = {
  music: "Music",
  sports: "Sports",
  entertainment: "Entertainment",
  news: "News",
};

export const FeedPost = ({ post, currentUserId, onPlayMusic, onDelete, onBlocked }) => {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState([]);
  const [commentCount, setCommentCount] = useState(0);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [deleting, setDeleting] = useState(false);

  const postId = post.id || post.post_id;
  const postType = post.post_type || "text";
  const isAgent = post.is_agent_post;
  const isMusic = postType === "music" && post.audio_url;
  const isImage = postType === "image" && post.image_url;
  // Only platform uploads play. video_type 'youtube' rows are legacy and
  // no longer creatable; they render as a caption rather than an embed.
  const isVideo = postType === "video" && post.video_url && post.video_type !== "youtube";
  const badgeLabel = isAgent && (AGENT_BADGE[post.category] || "News");
  const verifiedCount = post.verified_count || 0;
  const disputedCount = post.disputed_count || 0;
  const isOwner = currentUserId && currentUserId === post.user_id;

  const handleDelete = async () => {
    if (deleting) return;
    if (!window.confirm("Delete this post?")) return;
    setDeleting(true);
    try {
      await axiosInstance.delete(`/feed/${postType}/${postId}`);
      onDelete?.(post);
    } catch {
      window.alert("Failed to delete post.");
      setDeleting(false);
    }
  };

  const fetchComments = async () => {
    setCommentsLoading(true);
    try {
      const res = await axiosInstance.get(
        `/feed/comments/${postType}/${postId}`,
      );
      const list = Array.isArray(res.data) ? res.data : [];
      setComments(list);
      setCommentCount(list.length);
    } catch {
      // Leave the panel empty on failure.
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleToggleComments = () => {
    if (!showComments && comments.length === 0) fetchComments();
    setShowComments((prev) => !prev);
  };

  const handleSubmitComment = async (e) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text || submitting) return;
    setSubmitting(true);
    try {
      const res = await axiosInstance.post(
        `/feed/comments/${postType}/${postId}`,
        { content: text },
      );
      if (res.data) setComments((prev) => [...prev, res.data]);
      setCommentCount((prev) => prev + 1);
      setCommentText("");
    } catch {
      // Keep the textarea content for retry.
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await axiosInstance.delete(`/feed/comments/${commentId}`);
      setComments((prev) => prev.filter((c) => c.comment_id !== commentId));
      setCommentCount((prev) => Math.max(0, prev - 1));
    } catch {
      // No-op; comment stays visible on failure.
    }
  };

  return (
    <li className={styles.feedRow}>
      <div className={styles.feedHead}>
        {isAgent ? (
          <span className={styles.feedBadge}>{badgeLabel}</span>
        ) : (
          <>
            <span className={styles.feedUser}>@{post.username || "user"}</span>
            {/* Hidden below the public threshold like every other count. */}
            {showPublicCount(post.follower_count) && (
              <span className={styles.feedFollowers}>
                {post.follower_count.toLocaleString()} followers
              </span>
            )}
          </>
        )}
        <span className={styles.feedTime}>
          {formatRelativeTime(post.created_at)}
        </span>
        {isOwner && !isAgent && (
          <button
            type="button"
            className={styles.feedDelete}
            onClick={handleDelete}
            disabled={deleting}
            aria-label="Delete post"
            title="Delete this post"
          >
            {deleting ? "…" : "🗑"}
          </button>
        )}
        {currentUserId && !isOwner && post.user_id && (
          <ModerationMenu
            className={styles.feedMenu}
            reportLabel="Report post"
            reportTarget={{
              type: postTargetType(postType),
              id: postId,
              preview: post.content || post.caption || post.music_title || post.title || null,
            }}
            userId={post.user_id}
            username={post.username}
            onBlocked={onBlocked}
          />
        )}
      </div>

      {isMusic && (
        <div className={styles.feedMusicRow}>
          <button
            type="button"
            className={styles.feedPlayBtn}
            onClick={() => onPlayMusic(post)}
            aria-label={`Play ${post.music_title || "post"}`}
          >
            ▶
          </button>
          <span className={styles.feedMusicTitle}>
            {post.music_title || post.title || "Untitled"}
          </span>
        </div>
      )}

      {isImage && (
        <img
          src={resolveImageUrl(post.image_url)}
          alt=""
          className={styles.feedImage}
        />
      )}

      {isVideo && (
        /* Never autoplays. The audio player owns the bottom bar, and a feed
           that starts making noise beside it is a bad surprise.
           preload="metadata" gets a poster frame without pulling the file. */
        <video
          className={styles.feedVideo}
          src={post.playback_url || post.video_url}
          poster={post.thumbnail_url || undefined}
          controls
          preload="metadata"
          playsInline
        />
      )}

      {/* A #bars lyric annotation (Story 50) draws its own card in place of
          the post text, which is the same thing as plain text. */}
      {post.lyric_annotation_id ? (
        <LyricAnnotationCard
          annotation={annotationFromFeedPost(post)}
          currentUserId={currentUserId}
        />
      ) : (
        (post.content || post.caption) && (
          <p className={styles.feedBody}>{post.content || post.caption}</p>
        )
      )}

      {/* Favorite-album embed: rendered when the auto-poster
          attached an album to this post. Clickable card opens the
          artist panel — the conversation lives in the comments. */}
      {post.favorite_album_id && (
        <Link
          to={
            post.favorite_album_artist_id
              ? `/artist/${post.favorite_album_artist_id}`
              : "#"
          }
          className={styles.favoriteEmbed}
        >
          <img
            src={resolveImageUrl(
              post.favorite_album_image_url,
              "https://via.placeholder.com/96?text=Album",
            )}
            alt={post.favorite_album_name || "Album"}
            className={styles.favoriteEmbedThumb}
          />
          <div className={styles.favoriteEmbedMeta}>
            {post.favorite_song_title && (
              <span className={styles.favoriteEmbedSong}>
                ♪ {post.favorite_song_title}
              </span>
            )}
            <span className={styles.favoriteEmbedAlbum}>
              {post.favorite_album_name || "Album"}
            </span>
            {post.favorite_album_year && (
              <span className={styles.favoriteEmbedYear}>
                {post.favorite_album_year}
              </span>
            )}
          </div>
        </Link>
      )}

      {/* Timestamped song-comment embed: rendered when the
          PlayerBar auto-poster attached one. Card shows the album
          cover + a timestamp pill + the comment content. Clickable
          back to the artist panel; replies use the post's own
          comments thread (toggle below). */}
      {post.song_comment_id && (
        <Link
          to={
            post.song_comment_artist_id
              ? `/artist/${post.song_comment_artist_id}`
              : "#"
          }
          className={styles.songCommentEmbed}
        >
          <img
            src={resolveImageUrl(
              post.song_comment_album_image_url,
              "https://via.placeholder.com/96?text=Album",
            )}
            alt={post.song_comment_album_name || "Album"}
            className={styles.songCommentThumb}
          />
          <div className={styles.songCommentMeta}>
            <div className={styles.songCommentHeader}>
              <span className={styles.songCommentStamp}>
                ♪ {formatMSS(post.song_comment_timestamp)}
              </span>
              {post.song_comment_track_title && (
                <span className={styles.songCommentTrack}>
                  {post.song_comment_track_title}
                </span>
              )}
            </div>
            <p className={styles.songCommentContent}>
              {post.song_comment_content}
            </p>
            <span className={styles.songCommentAlbumLine}>
              {post.song_comment_album_name}
              {post.song_comment_artist_name
                ? ` · ${post.song_comment_artist_name}`
                : ""}
            </span>
          </div>
        </Link>
      )}

      {isAgent && post.source_url && (
        <a
          href={post.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.feedSource}
        >
          Read source ↗
        </a>
      )}

      {/* Verdict badges from the fact-checker agent. */}
      {(verifiedCount > 0 || disputedCount > 0) && (
        <div className={styles.verdictRow}>
          {verifiedCount > 0 && (
            <span className={styles.verifiedBadge}>
              ✓ Verified ({verifiedCount})
            </span>
          )}
          {disputedCount > 0 && (
            <span className={styles.disputedBadge}>
              ⚠ Disputed ({disputedCount})
            </span>
          )}
        </div>
      )}

      {/* Comments need an account to read or write (the endpoint is
          signed-in only), so guests on the public feed don't get the toggle. */}
      {currentUserId && (
        <button
          type="button"
          className={styles.commentToggle}
          onClick={handleToggleComments}
        >
          💬 {commentCount > 0 ? commentCount : ""}{" "}
          {commentCount === 1 ? "Comment" : "Comments"}
        </button>
      )}

      {showComments && (
        <div className={styles.commentsSection}>
          {commentsLoading ? (
            <p className={styles.commentsHint}>Loading…</p>
          ) : comments.length === 0 ? (
            <p className={styles.commentsHint}>No comments yet.</p>
          ) : (
            <ul className={styles.commentsList}>
              {comments.map((c) => (
                <li key={c.comment_id} className={styles.commentItem}>
                  <div className={styles.commentHead}>
                    <Link
                      to={`/profile/${c.user_id}`}
                      className={styles.commentUser}
                    >
                      @{c.username}
                    </Link>
                    <span className={styles.commentTime}>
                      {formatRelativeTime(c.created_at)}
                    </span>
                    {c.user_id === currentUserId && (
                      <button
                        type="button"
                        className={styles.commentDelete}
                        onClick={() => handleDeleteComment(c.comment_id)}
                        aria-label="Delete comment"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <p className={styles.commentBody}>{c.content}</p>
                </li>
              ))}
            </ul>
          )}

          {currentUserId && (
            <form
              className={styles.commentForm}
              onSubmit={handleSubmitComment}
            >
              <input
                type="text"
                className={styles.commentInput}
                placeholder="Write a comment…"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                maxLength={500}
                disabled={submitting}
              />
              <button
                type="submit"
                className={styles.commentSubmit}
                disabled={!commentText.trim() || submitting}
              >
                {submitting ? "…" : "Post"}
              </button>
            </form>
          )}
        </div>
      )}
    </li>
  );
};

const PositionSelector = ({ profileList, onSelect, onClose }) => {
  const slots = Array.from({ length: 20 }, (_, i) => i + 1);
  const occupiedMap = {};
  profileList.forEach((a) => {
    if (a.position) occupiedMap[a.position] = a.artist_name;
  });

  return (
    <div className={styles.posOverlay} onClick={onClose}>
      <div className={styles.posSelector} onClick={(e) => e.stopPropagation()}>
        <div className={styles.posHeader}>
          <span>Choose a position</span>
          <button className={styles.posClose} onClick={onClose}>
            &times;
          </button>
        </div>
        <div className={styles.posGrid}>
          {slots.map((n) => {
            const who = occupiedMap[n];
            return (
              <button
                key={n}
                className={`${styles.posSlot} ${
                  who ? styles.posSlotOccupied : styles.posSlotEmpty
                }`}
                disabled={!!who}
                onClick={() => !who && onSelect(n)}
                title={who || `Add at #${n}`}
              >
                <span className={styles.posSlotNum}>{n}</span>
                {who && <span className={styles.posSlotName}>{who}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/**
 * A filter pill as query params for /artists.
 *
 * One place, used by both the filter change and the load-more, because the
 * failure mode when they disagree is silent: page two returns a different
 * set and gets appended to the list you're looking at.
 */
export const filterParams = (filter) => {
  if (filter?.type === "genre") return { genre: filter.value };
  if (filter?.type === "region") return { region: filter.value };
  return {};
};

const ArtistPanel = () => {
  const { artistId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { isLoggedIn, user } = useSelector((state) => state.auth);
  const claimRequests = useSelector((state) => state.auth.claimRequests);
  const profileList = useSelector((state) => state.profileList.list);
  const allArtists = useSelector((state) => state.artists.artists);
  const artistsPage = useSelector((state) => state.artists.page);
  const artistsHasMore = useSelector((state) => state.artists.hasMore);
  const artistsLoadingMore = useSelector((state) => state.artists.loadingMore);

  const [liveRecordings, setLiveRecordings] = useState([]);
  const [featuredVideoId, setFeaturedVideoId] = useState(null);
  const [loadingRecording, setLoadingRecording] = useState(null);
  const [awards, setAwards] = useState([]);
  const [stanRank, setStanRank] = useState(null);
  const [artistMusicPosts, setArtistMusicPosts] = useState([]);
  const [artistEvents, setArtistEvents] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [artist, setArtist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [globalFeed, setGlobalFeed] = useState([]);
  // New releases for the strip at the top of the feed (Story 49). Kept
  // apart from globalFeed so deletes, blocks and refetches never touch them.
  const [newReleases, setNewReleases] = useState([]);
  const [feedFilter, setFeedFilter] = useState("all");
  const [artistNews, setArtistNews] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showPositionSelector, setShowPositionSelector] = useState(false);
  const [showGuestPrompt, setShowGuestPrompt] = useState(false);
  const [showClaimModal, setShowClaimModal] = useState(false);
  const [activeFilter, setActiveFilter] = useState({ type: "all", value: "" });
  const [showEventCreator, setShowEventCreator] = useState(false);
  const [upcomingReleases, setUpcomingReleases] = useState([]);
  // Per-artist favorites — current user's picks (max 5 albums / 3 songs
  // per album). Reset on artist switch + refetched in the same effect
  // that loads the rest of the panel data.
  const [myFavorites, setMyFavorites] = useState({ albums: [], songs: [] });
  // Community aggregate — "Top albums on stanbox" for the active
  // artist. Rendered below the Feed box. Backend returns rows with
  // pick_count + picker_user_ids[]. Anonymous-readable.
  const [topAlbums, setTopAlbums] = useState([]);

  // Upcoming releases for the bottom New Music section. Fetched once
  // per session — doesn't change with the active artist.
  useEffect(() => {
    axiosInstance
      .get("/music/upcoming")
      .then((res) =>
        setUpcomingReleases(Array.isArray(res.data) ? res.data : []),
      )
      .catch(() => setUpcomingReleases([]));
  }, []);

  // Ensure the global artist list is loaded — rank + prev/next depend on it.
  useEffect(() => {
    if (allArtists.length === 0) dispatch(fetchArtists());
  }, [allArtists.length, dispatch]);

  useEffect(() => {
    if (isLoggedIn) dispatch(fetchProfileList());
  }, [isLoggedIn, dispatch]);

  // Global feed is decoupled from the active artist — it's the social /
  // news layer of the platform that stays put as you flip artists. Only
  // refetch on login state change.
  // Guests get the bot accounts' public feed (news, sports, entertainment)
  // so the box isn't empty; fans' posts stay behind sign-in.
  // include=album asks for artists' album drops too (Story 49). The API
  // only sends them on request, because older iOS builds can't decode them.
  useEffect(() => {
    axiosInstance
      .get(isLoggedIn ? "/feed" : "/feed/public", { params: FEED_PARAMS })
      .then((res) => setGlobalFeed(Array.isArray(res.data) ? res.data : []))
      .catch(() => setGlobalFeed([]));
  }, [isLoggedIn]);

  // Same for everyone, so fetched once. A failure just means no release
  // posts; the feed itself is unaffected.
  useEffect(() => {
    axiosInstance
      .get("/albums/new-releases")
      .then((res) => setNewReleases(Array.isArray(res.data) ? res.data : []))
      .catch(() => setNewReleases([]));
  }, []);

  // When no artistId is in the URL, default to the top-ranked artist.
  const targetId = artistId || allArtists[0]?.artist_id;
  // "Fans Also Love", falling back to similar-sound artists when Top 20
  // co-listing is too sparse. See useSimilarArtists.
  const { artists: relatedArtists, title: relatedTitle } = useSimilarArtists(targetId);

  useEffect(() => {
    if (!targetId) return;
    // The previous artist stays on screen until the next one arrives.
    // Clearing it emptied the whole panel on every switch, so the page
    // collapsed to "Loading artist…" and jumped (Story 58), and the landing
    // wheel above was torn down and rebuilt on every turn.
    let stale = false;
    setLoading(true);
    setArtistNews([]);
    setLiveRecordings([]);
    setAwards([]);
    setStanRank(null);
    setArtistMusicPosts([]);
    setFeaturedVideoId(null);
    setArtistEvents([]);
    setVerifications([]);
    setMyFavorites({ albums: [], songs: [] });
    setTopAlbums([]);

    axiosInstance
      .get(`/artists/${targetId}`)
      .then((res) => {
        // A slower answer for an artist already left behind must not
        // replace the one now open.
        if (!stale) setArtist(res.data.artist || res.data);
      })
      .catch(() => {
        if (!stale && artistId) navigate("/", { replace: true });
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });

    axiosInstance
      .get(`/communities/artist/${targetId}/feed`)
      .then((res) => {
        const rows = Array.isArray(res.data) ? res.data : [];
        setArtistNews(rows.filter((p) => p.username === "9by4News"));
      })
      .catch(() => setArtistNews([]));

    // Internet Archive live-recordings (bootleg concerts). 200+ rows in
    // prod across 118 artists — older acts like Nirvana, Tracy Chapman.
    axiosInstance
      .get(`/live-recordings?artist_id=${targetId}&limit=50`)
      .then((res) => setLiveRecordings(res.data?.recordings || []))
      .catch(() => setLiveRecordings([]));

    // Tour dates / events posted by the verified-artist owner. Backend
    // filters via users.artist_id join (events table has no direct
    // artist_id column).
    axiosInstance
      .get(`/events?artist_id=${targetId}`)
      .then((res) => setArtistEvents(Array.isArray(res.data) ? res.data : []))
      .catch(() => setArtistEvents([]));

    // Awards (Grammys, BETs, etc.) — credibility signal in the hero meta.
    axiosInstance
      .get(`/awards/${targetId}`)
      .then((res) => setAwards(Array.isArray(res.data) ? res.data : []))
      .catch(() => setAwards([]));

    // User-uploaded music posts ABOUT or BY this specific artist.
    // Distinct from the global Feed; surfaces fan/artist tracks tied
    // to the active panel.
    axiosInstance
      .get(`/music/posts/artist/${targetId}`)
      .then((res) =>
        setArtistMusicPosts(Array.isArray(res.data) ? res.data : []),
      )
      .catch(() => setArtistMusicPosts([]));

    // My Stan Rank — only meaningful when logged in. Returns null if
    // the user has no rank yet for this artist (effect handles that).
    if (isLoggedIn) {
      axiosInstance
        .get(`/communities/artist/${targetId}/my-rank`)
        .then((res) => setStanRank(res.data || null))
        .catch(() => setStanRank(null));
    }

    // Fact-checker verdict counts rolled up at the artist level.
    // Returns [{ verdict, count }] — dormant for most artists right
    // now (factchecker has 7 verdicts total in prod, none tagged to
    // artist communities yet).
    axiosInstance
      .get(`/artists/${targetId}/verifications`)
      .then((res) => setVerifications(Array.isArray(res.data) ? res.data : []))
      .catch(() => setVerifications([]));

    // My favorites for this artist (5 albums × 3 songs cap). Anonymous
    // users get an empty object; the endpoint is auth-gated.
    if (isLoggedIn) {
      axiosInstance
        .get(`/favorites/artist/${targetId}/me`)
        .then((res) =>
          setMyFavorites({
            albums: Array.isArray(res.data?.albums) ? res.data.albums : [],
            songs: Array.isArray(res.data?.songs) ? res.data.songs : [],
          }),
        )
        .catch(() => setMyFavorites({ albums: [], songs: [] }));
    }

    // Community aggregate of favorite picks across all stans. Public
    // endpoint — no auth gate. Updates as users add/remove picks.
    axiosInstance
      .get(`/favorites/artist/${targetId}/top-albums?limit=10`)
      .then((res) => setTopAlbums(Array.isArray(res.data) ? res.data : []))
      .catch(() => setTopAlbums([]));

    // Featured YouTube video for the blurred/muted hero background.
    // Backend lazy-fetches from YouTube search on cache miss; a 204
    // response means "no usable video for this artist," handled by
    // the empty-string guard in the render.
    axiosInstance
      .get(`/artists/${targetId}/featured-video`)
      .then((res) => setFeaturedVideoId(res.data?.video_id || null))
      .catch(() => setFeaturedVideoId(null));

    return () => {
      stale = true;
    };
  }, [targetId, artistId, navigate, isLoggedIn]);

  // Pulls the next batch when the rankings list nears the end of what's
  // loaded. fetchMoreArtists appends rather than replacing, and existed
  // unused since the list was written — nothing ever called it, which is
  // why browsing dead-ended at the first page regardless of its size.
  //
  // It has to carry the same filter as the request that opened the list.
  // Without that, page two comes back unfiltered and gets appended to a
  // filtered list, so scrolling a genre quietly fills it with everyone.
  //
  // Declared above the early returns below: a hook after them runs
  // conditionally, and React needs the same hook order on every render.
  // Video lives as a filter on the feed rather than its own page. A page
  // with no uploads is dead; an empty filter on a working feed is just an
  // empty filter, with the composer still right there.
  const feedFiltered =
    feedFilter === "video"
      ? globalFeed.filter((p) => p.post_type === "video")
      : globalFeed;

  const handleNeedMore = useCallback(() => {
    if (artistsLoadingMore || !artistsHasMore) return;
    dispatch(
      fetchMoreArtists({ page: artistsPage + 1, ...filterParams(activeFilter) })
    );
  }, [dispatch, artistsPage, artistsHasMore, artistsLoadingMore, activeFilter]);

  if (loading && !artist) {
    return (
      <div className={styles.loadingState}>
        <p>Loading artist…</p>
      </div>
    );
  }
  if (!artist) return null;

  const rankIndex = allArtists.findIndex(
    (a) => a.artist_id === artist.artist_id,
  );
  const rank = rankIndex >= 0 ? rankIndex + 1 : null;

  // Re-pull favorites after add/remove. Cheap (rows are small) and
  // avoids needing optimistic state in two places. Also refreshes the
  // community aggregate since the user's pick changes the totals.
  const refreshFavorites = () => {
    if (!isLoggedIn) return;
    axiosInstance
      .get(`/favorites/artist/${artist.artist_id}/me`)
      .then((res) =>
        setMyFavorites({
          albums: Array.isArray(res.data?.albums) ? res.data.albums : [],
          songs: Array.isArray(res.data?.songs) ? res.data.songs : [],
        }),
      )
      .catch(() => {});
    axiosInstance
      .get(`/favorites/artist/${artist.artist_id}/top-albums?limit=10`)
      .then((res) => setTopAlbums(Array.isArray(res.data) ? res.data : []))
      .catch(() => {});
  };

  const favoritedAlbumIds = new Set(
    myFavorites.albums.map((a) => a.album_id),
  );
  const songsByAlbum = myFavorites.songs.reduce((acc, s) => {
    (acc[s.album_id] ||= []).push(s);
    return acc;
  }, {});

  const inList = profileList.some((a) => a.artist_id === artist.artist_id);

  // Rankings rows carry their own add button. Guests get the auth wall
  // rather than a silent no-op, per the browse-free / commit-gated rule.
  const rankInList = new Set(profileList.map((a) => a.artist_id));
  const handleRankAdd = (a) => {
    if (!isLoggedIn) {
      setShowGuestPrompt(true);
      return;
    }
    dispatch(addArtistToProfileList(a));
  };
  const myEntry = profileList.find((a) => a.artist_id === artist.artist_id);
  const listFull = profileList.length >= 20;

  const handlePositionSelect = async (pos) => {
    setShowPositionSelector(false);
    await dispatch(addArtistToProfileList(artist));
    const currentIds = profileList
      .map((a) => a.artist_id)
      .filter((id) => id !== artist.artist_id);
    currentIds.splice(pos - 1, 0, artist.artist_id);
    dispatch(reorderProfileList(currentIds));
  };

  const handleChangePosition = (pos) => {
    setShowPositionSelector(false);
    const newOrder = profileList
      .map((a) => a.artist_id)
      .filter((id) => id !== artist.artist_id);
    newOrder.splice(pos - 1, 0, artist.artist_id);
    dispatch(reorderProfileList(newOrder));
  };

  const playableFeed = globalFeed.filter(
    (p) => p.post_type === "music" && p.audio_url,
  );
  const playFeedPost = (post) => {
    const startIndex = playableFeed.findIndex(
      (p) => p.post_id === post.post_id || p.id === post.id,
    );
    if (startIndex < 0) return;
    dispatch(
      setQueue({
        tracks: playableFeed.map((p) => ({
          post_id: p.post_id || p.id,
          title: p.music_title || p.title,
          audio_url: p.audio_url,
          username: p.username,
          artist_name: p.username,
          album_image_url: p.image_url || artist.image_url,
        })),
        startIndex,
      }),
    );
  };

  // After UploadModal posts text/photo/video/music, refresh the global
  // feed so the new post appears at the top.
  const handlePostCreated = async () => {
    setUploadOpen(false);
    try {
      const res = await axiosInstance.get("/feed", { params: FEED_PARAMS });
      setGlobalFeed(Array.isArray(res.data) ? res.data : []);
    } catch {
      // Leave the feed as-is on refetch failure.
    }
  };

  // When a FeedPost deletes itself, drop it from the in-memory list
  // immediately (no refetch needed).
  const handlePostDeleted = (post) => {
    const id = post.id || post.post_id;
    setGlobalFeed((prev) =>
      prev.filter((p) => (p.id || p.post_id) !== id),
    );
  };

  // Blocking someone drops their posts now; the server only filters them out
  // on the next fetch, and a post you just blocked still sitting there reads
  // as the block having failed.
  const handleUserBlocked = (blockedUserId) => {
    setGlobalFeed((prev) => prev.filter((p) => p.user_id !== blockedUserId));
  };

  // FiltersBar choice → the rankings list's data (and hero on filter change).
  // "my list" scopes to the user's Top 20; genre / region apply substring
  // filters against the relevant columns; "all" passes through.
  const profileListIds = new Set(profileList.map((a) => a.artist_id));
  // Genre and region are filtered by the server now, so the rows arriving
  // here are already the right ones — filtering again locally would be a
  // second, narrower pass over a set that has been correctly narrowed.
  //
  // "My list" stays local, and is correct that way rather than merely
  // convenient: adding an artist to a list increments their clout, the list
  // is sorted by clout, and only ~57 artists have any. Every artist in
  // anyone's list is therefore inside the first page. Verified against
  // production — all 73 list rows across all users fall in the first 200.
  const applyFilter = (artists, filter) => {
    if (filter.type === "mylist") {
      return artists.filter((a) => profileListIds.has(a.artist_id));
    }
    return artists;
  };
  const filteredArtists = applyFilter(allArtists, activeFilter);

  // Prev/next on the featured card. These existed before as the ▲/▼ flip
  // arrows and were dropped with the rankings-first pivot on the reasoning
  // that the visible list replaced them. In use it turned out the list
  // answers "who else is there", not "show me the next one" — so they're
  // back, but stepping through the filtered order rather than the global
  // one, so they agree with whatever the pills are showing.
  const filteredIndex = filteredArtists.findIndex(
    (a) => a.artist_id === artist?.artist_id
  );
  const prevArtist =
    filteredIndex > 0 ? filteredArtists[filteredIndex - 1] : null;
  const nextArtist =
    filteredIndex >= 0 && filteredIndex < filteredArtists.length - 1
      ? filteredArtists[filteredIndex + 1]
      : null;

  // The cards stacked behind the active one are the artists you'd reach by
  // hitting next — so the stack previews the deck rather than being three
  // empty rectangles. Falls back to fewer layers near the end of the list.
  const deckPreview = filteredArtists.slice(
    Math.max(0, filteredIndex + 1),
    Math.max(0, filteredIndex + 1) + 3
  );

  // Passive filter — updates activeFilter, which flows to the
  // Rankings box directly below the pill strip. Rank card rows
  // navigate on click, so users who want to jump to someone in
  // the filter still can. The previous auto-navigate on filter
  // change caused an unwanted whole-panel re-mount.
  // Genre and region now filter server-side, across all 112k artists rather
  // than whatever page happened to be loaded. "My list" stays client-side on
  // purpose — see applyFilter.
  const handleFilterChange = (filter) => {
    setActiveFilter(filter);
    // Always refetch, including for "my list" and "all", where filterParams
    // is empty and this restores the unfiltered set. Skipping the fetch
    // there would leave whatever the previous pill loaded still in state —
    // pick a genre, then "my list", and you'd see only the artists in your
    // list who also matched that genre.
    dispatch(fetchArtists(filterParams(filter)));
  };

  const albums = artist.albums || [];
  const canClaim =
    isLoggedIn &&
    user &&
    !user.artist_id &&
    !artist.is_verified &&
    !claimRequests?.some(
      (c) => c.status === "pending" && c.artist_id === artist.artist_id,
    );
  const claimPending = claimRequests?.some(
    (c) => c.status === "pending" && c.artist_id === artist.artist_id,
  );
  const isOwner = user?.artist_id === artist.artist_id;

  return (
    <div className={styles.page}>
      {/* Muted blurred YouTube background, fixed to the viewport so it
          covers the entire ArtistPanel layout (not just the hero).
          Boxes + filter rail have solid backgrounds so the video shows
          through the negative space between them. key={featuredVideoId}
          forces a clean tear-down + re-mount when the artist switches.
          pointer-events:none + z-index:-1 so it never steals clicks
          or focus. */}
      {featuredVideoId && (
        <div className={styles.bgVideoLayer} aria-hidden="true">
          <iframe
            key={featuredVideoId}
            className={styles.bgVideoFrame}
            src={
              `https://www.youtube.com/embed/${featuredVideoId}` +
              `?autoplay=1&mute=1&loop=1&controls=0&modestbranding=1` +
              `&playsinline=1&disablekb=1&iv_load_policy=3` +
              `&playlist=${featuredVideoId}`
            }
            title="Artist background video"
            frameBorder="0"
            allow="autoplay; encrypted-media"
            tabIndex={-1}
          />
        </div>
      )}

      <div className={styles.panel}>
        {/* Horizontal filter strip pinned to the top of the panel.
            Replaces the old left rail — puts the pills right where
            the eye lands so the effect on Rankings below is immediately
            visible when a filter changes. */}
        <div className={styles.filterStrip}>
          <FiltersBar
            activeFilter={activeFilter}
            onFilterChange={handleFilterChange}
            isLoggedIn={isLoggedIn}
            hasListItems={profileList.length > 0}
          />
        </div>

        {isOwner && (
          <div className={styles.topBar}>
            <button
              type="button"
              className={styles.editWorldLink}
              onClick={() => setShowEventCreator((v) => !v)}
            >
              {showEventCreator ? "Close event form" : "+ Add event"}
            </button>
            <Link to="/artist-settings" className={styles.editWorldLink}>
              Edit your world
            </Link>
          </div>
        )}

        {/* Owner-only event creation, popped from the topBar so it
            only takes vertical space when the artist opens it. */}
        {isOwner && showEventCreator && (
          <div className={styles.eventCreatorDrawer}>
            <EventCreator
              compact
              onEventCreated={() => {
                axiosInstance
                  .get(`/events?artist_id=${targetId}`)
                  .then((res) =>
                    setArtistEvents(Array.isArray(res.data) ? res.data : []),
                  )
                  .catch(() => {});
                setShowEventCreator(false);
              }}
            />
          </div>
        )}

        {/* The ranking as one list in two parts: #1-20 on the wheel, #21
            onward in a fixed-height list under it. Replaced the five-card
            Rankings deck, whose next arrow cleared and refetched the whole
            panel on every click (Story 58). */}
        <LandingRankings
          artists={filteredArtists}
          filterLabel={activeFilter.type !== "all" ? activeFilter.value : ""}
          activeId={artist?.artist_id}
          onSelect={(a, opts) => navigate(`/artist/${a.artist_id}`, opts)}
          onAdd={handleRankAdd}
          inList={rankInList}
          onNeedMore={handleNeedMore}
          hasMore={artistsHasMore}
          loadingMore={artistsLoadingMore}
        />

        {/* TrendingShelf hoisted from the bottom row so the FOMO
            signal (who's getting added) sits in the user's eye-line
            from the moment they land. Self-renders nothing when
            there's no trending data. */}
        <div className={styles.trendingTop}>
          <TrendingShelf
            onArtistClick={(a) => navigate(`/artist/${a.artist_id}`)}
          />
        </div>

        <div className={styles.twoCol}>
          {/* ---- LEFT: Rankings (top, so filter-pill effect is in
                the same eye-line) → Feed → Top Albums on stanbox ---- */}
          <aside className={styles.feedCol}>
            <div className={styles.box}>
              <header className={styles.boxHeader}>
                <span>Feed</span>
                <span className={styles.feedFilters} role="group" aria-label="Filter the feed">
                  {[
                    ["all", "All"],
                    ["video", "Video"],
                  ].map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      className={`${styles.feedFilterPill} ${
                        feedFilter === value ? styles.feedFilterPillOn : ""
                      }`}
                      onClick={() => setFeedFilter(value)}
                      aria-pressed={feedFilter === value}
                    >
                      {label}
                    </button>
                  ))}
                </span>
                <Link
                  to="/rooms"
                  className={styles.feedHeaderIcon}
                  title="Live rooms"
                  aria-label="Live rooms"
                >
                  🎙
                </Link>
              </header>

            {isLoggedIn && (
              <FeedComposerBar user={user} onCompose={() => setUploadOpen(true)} />
            )}

            <div className={styles.boxScroll}>
              {feedFilter !== "video" && <NewReleasesStrip releases={newReleases} />}
              {!isLoggedIn && feedFiltered.length === 0 ? (
                <div className={styles.emptyState}>
                  <p>Log in to see the feed.</p>
                </div>
              ) : feedFiltered.length === 0 ? (
                <div className={styles.emptyState}>
                  <p>
                    {feedFilter === "video"
                      ? "No videos yet — post the first one."
                      : "No posts in the feed yet."}
                  </p>
                </div>
              ) : (
                <>
                  {!isLoggedIn && (
                    <p className={styles.guestFeedNote}>
                      StanBox news, sports and entertainment.{" "}
                      <Link to="/signup">Sign up</Link> to see what fans are
                      posting.
                    </p>
                  )}
                  <ul className={styles.feedList}>
                  {feedFiltered.map((post, idx) =>
                    post.post_type === "album" ? (
                      // Album ids and post ids are separate sequences.
                      <AlbumDropPost key={`album-${post.album_id}`} post={post} />
                    ) : (
                      <FeedPost
                        key={post.id || post.post_id || idx}
                        post={post}
                        currentUserId={user?.id ?? user?.user_id}
                        onPlayMusic={playFeedPost}
                        onDelete={handlePostDeleted}
                        onBlocked={handleUserBlocked}
                      />
                    ),
                  )}
                </ul>
                </>
              )}
            </div>
          </div>

          {/* Community aggregate of favorite picks for this artist.
              Hidden until at least one stan has picked something. */}
          {topAlbums.length > 0 && (
            <div className={styles.box}>
              <header className={styles.boxHeader}>
                <span>Top Albums on stanbox</span>
              </header>
              <div className={styles.boxScroll}>
                <ol className={styles.topAlbumsList}>
                  {topAlbums.map((album, idx) => (
                    <li key={album.album_id} className={styles.topAlbumRow}>
                      <span className={styles.topAlbumRank}>#{idx + 1}</span>
                      <img
                        src={resolveImageUrl(
                          album.album_image_url,
                          "https://via.placeholder.com/80?text=Album",
                        )}
                        alt={album.album_name}
                        className={styles.topAlbumThumb}
                      />
                      <div className={styles.topAlbumMeta}>
                        <span className={styles.topAlbumName}>
                          {album.album_name}
                        </span>
                        {album.year && (
                          <span className={styles.topAlbumYear}>
                            {album.year}
                          </span>
                        )}
                        <span className={styles.topAlbumTally}>
                          Picked by {album.pick_count}{" "}
                          {album.pick_count === 1 ? "stan" : "stans"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </aside>

        {/* ---- CENTER: Card hero ---- */}
        {/* Companion column — the featured artist and everything about
            them. Was the centre protagonist; under the rankings-first
            hierarchy it's the detail view for whichever artist is open. */}
        <div className={styles.companionCol}>
        <section className={styles.hero}>
          <div className={styles.deck}>
            {[2, 1, 0].map((depth) => {
              const upcoming = deckPreview[depth];
              return (
                <div
                  key={depth}
                  className={`${styles.deckLayer} ${
                    styles[`deckLayer${depth + 1}`]
                  }`}
                  aria-hidden="true"
                >
                  {upcoming && (
                    <img
                      src={resolveImageUrl(
                        upcoming.image_url,
                        "https://via.placeholder.com/360?text=?",
                      )}
                      alt=""
                      className={styles.deckLayerImage}
                    />
                  )}
                </div>
              );
            })}

            {/* The whole featured card is the primary "stan this artist"
                affordance. No visible chip/button — clicking the image
                opens the position picker (logged-in) or the guest signup
                prompt (guest). The old top-right `+` chip is retired
                since the whole card is now the click target. */}
            <article
              className={styles.card}
              role="button"
              tabIndex={0}
              aria-label={
                !isLoggedIn
                  ? `Sign up to stan ${artist.artist_name || "this artist"}`
                  : inList
                    ? `${artist.artist_name} is in your Top 20`
                    : listFull
                      ? "Your Top 20 is full — tap to manage"
                      : `Add ${artist.artist_name} to your Top 20`
              }
              onClick={() => {
                if (!isLoggedIn) {
                  setShowGuestPrompt(true);
                  return;
                }
                if (inList) {
                  toast.info(
                    `Already in your Top 20${myEntry?.position ? ` — #${myEntry.position}` : ""}`,
                  );
                  return;
                }
                setShowPositionSelector(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.currentTarget.click();
                }
              }}
            >
              {rank != null && (
                <span className={styles.cardRank}>#{rank}</span>
              )}
              <img
                src={resolveImageUrl(
                  artist.image_url,
                  "https://via.placeholder.com/360?text=?",
                )}
                alt={artist.artist_name || "Artist"}
                className={styles.cardImage}
              />
              <div className={styles.cardBody}>
                <h1 className={styles.cardName}>
                  {artist.artist_name || "N/A"}
                </h1>
                <div className={styles.cardMeta}>
                  {showPublicCount(artist.count) && (
                    <span className={styles.cardFans}>
                      {artist.count.toLocaleString()} fans
                    </span>
                  )}
                  {artist.genre && (
                    <span className={styles.cardChip}>{artist.genre}</span>
                  )}
                  {artist.region && (
                    <span className={styles.cardChip}>{artist.region}</span>
                  )}
                </div>
              </div>
            </article>

            {(prevArtist || nextArtist) && (
              <nav className={styles.cardNav} aria-label="Move through rankings">
                <button
                  type="button"
                  className={styles.cardNavBtn}
                  onClick={() =>
                    prevArtist && navigate(`/artist/${prevArtist.artist_id}`)
                  }
                  disabled={!prevArtist}
                  aria-label="Previous ranked artist"
                >
                  ‹
                </button>
                <span className={styles.cardNavLabel}>
                  {filteredIndex >= 0
                    ? `#${filteredIndex + 1} of ${filteredArtists.length}`
                    : ""}
                </span>
                <button
                  type="button"
                  className={styles.cardNavBtn}
                  onClick={() =>
                    nextArtist && navigate(`/artist/${nextArtist.artist_id}`)
                  }
                  disabled={!nextArtist}
                  aria-label="Next ranked artist"
                >
                  ›
                </button>
              </nav>
            )}
          </div>

          {rank && <div className={`${styles.rankBig} ${rank === 1 ? styles.rankBigFirst : ""}`}>{ordinal(rank)}</div>}

          {/* Group <-> member relationships from the group_members
              table. The artist GET payload embeds both arrays — empty
              for most artists, so the strips render conditionally. */}
          {Array.isArray(artist.members) && artist.members.length > 0 && (
            <div className={styles.memberStrip}>
              <span className={styles.memberStripLabel}>Members</span>
              <ul className={styles.memberAvatarRow}>
                {artist.members.slice(0, 8).map((m) => (
                  <li key={m.artist_id}>
                    <button
                      type="button"
                      className={styles.memberAvatarBtn}
                      onClick={() => navigate(`/artist/${m.artist_id}`)}
                      title={m.artist_name}
                      aria-label={m.artist_name}
                    >
                      <img
                        src={resolveImageUrl(
                          m.image_url,
                          "https://via.placeholder.com/40?text=?",
                        )}
                        alt=""
                        className={styles.memberAvatar}
                      />
                    </button>
                  </li>
                ))}
                {artist.members.length > 8 && (
                  <li className={styles.memberAvatarMore}>
                    +{artist.members.length - 8}
                  </li>
                )}
              </ul>
            </div>
          )}

          {Array.isArray(artist.groups) && artist.groups.length > 0 && (
            <div className={styles.memberStrip}>
              <span className={styles.memberStripLabel}>Member of</span>
              <ul className={styles.memberAvatarRow}>
                {artist.groups.slice(0, 8).map((g) => (
                  <li key={g.artist_id}>
                    <button
                      type="button"
                      className={styles.memberAvatarBtn}
                      onClick={() => navigate(`/artist/${g.artist_id}`)}
                      title={g.artist_name}
                      aria-label={g.artist_name}
                    >
                      <img
                        src={resolveImageUrl(
                          g.image_url,
                          "https://via.placeholder.com/40?text=?",
                        )}
                        alt=""
                        className={styles.memberAvatar}
                      />
                    </button>
                  </li>
                ))}
                {artist.groups.length > 8 && (
                  <li className={styles.memberAvatarMore}>
                    +{artist.groups.length - 8}
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className={styles.cardMeta}>
            {showPublicCount(artist.count) && (
              <span className={styles.cloutLine}>
                {artist.count.toLocaleString()} fans claim them
              </span>
            )}

            {/* My Stan Rank — only when the user has actually been
                ranked for this artist's community. */}
            {stanRank && stanRank.tier && (
              <span className={styles.stanRankBadge}>
                Your tier: <strong>{stanRank.tier}</strong>
                {typeof stanRank.score === "number" &&
                  ` · ${stanRank.score} pts`}
              </span>
            )}

            {/* Fact-checker verdict counts rolled up at the artist
                level. Hidden when both counts are zero. */}
            {(() => {
              const v = verifications.find((x) => x.verdict === "verified")?.count || 0;
              const d = verifications.find((x) => x.verdict === "disputed")?.count || 0;
              if (v === 0 && d === 0) return null;
              return (
                <div className={styles.verdictRow}>
                  {v > 0 && (
                    <span className={styles.verifiedBadge}>
                      ✓ Verified ({v})
                    </span>
                  )}
                  {d > 0 && (
                    <span className={styles.disputedBadge}>
                      ⚠ Disputed ({d})
                    </span>
                  )}
                </div>
              );
            })()}

            <div className={styles.tagRow}>
              {/* A US artist shows their state; anyone else their country
                  (Story 57: the country used to sit in `state`). */}
              {(artist.state || artist.country) && (
                <span className={styles.tag}>{artist.state || artist.country}</span>
              )}
              {artist.region && (
                <span className={styles.tag}>{artist.region}</span>
              )}
              {artist.label && (
                <span className={styles.tag}>{artist.label}</span>
              )}
            </div>

            {/* Awards — compact trophy row. Up to 6 visible inline; the
                rest collapse into a "+N more" pill. */}
            {awards.length > 0 && (
              <div className={styles.awardsRow}>
                {awards.slice(0, 6).map((a) => (
                  <span
                    key={a.award_id}
                    className={styles.awardChip}
                    title={[a.award_name, a.category, a.year]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    🏆 {a.year || ""}
                  </span>
                ))}
                {awards.length > 6 && (
                  <span className={styles.awardMore}>
                    +{awards.length - 6} more
                  </span>
                )}
              </div>
            )}

          </div>
        </section>

        {/* ---- RIGHT: Music (top, compact 2x2) + News/Events (below) ---- */}
        <div className={styles.rightCol}>
          {/* Album of the Quarter, top-right. Renders nothing until the
              server has something to say, so it never reserves space for a
              skeleton in a slot this small. */}
          <PicksSpotlight />

          <div className={styles.box}>
            <header className={styles.boxHeader}>
              <span>Music</span>
              {isLoggedIn && albums.length > 0 && (
                <span className={styles.favoritesCount}>
                  {myFavorites.albums.length}/5 picks
                </span>
              )}
            </header>
            <div className={styles.boxScroll}>
              {albums.length === 0 ? (
                <div className={styles.emptyState}>
                  <p>No albums yet.</p>
                </div>
              ) : (
                <ul className={styles.musicList}>
                  {albums.map((album) => {
                    const isFav = favoritedAlbumIds.has(album.album_id);
                    const songs = songsByAlbum[album.album_id] || [];
                    return (
                      <li key={album.album_id} className={styles.musicRow}>
                        <img
                          src={resolveImageUrl(
                            album.album_image_url,
                            "https://via.placeholder.com/80?text=Album",
                          )}
                          alt={album.album_name}
                          className={styles.musicThumb}
                        />
                        <div className={styles.musicInfo}>
                          <span className={styles.musicName}>
                            {album.album_name}
                          </span>
                          {(album.year || releaseTypeBadge(album.release_type)) && (
                            <span className={styles.musicYear}>
                              {album.year}
                              <ReleaseTypeBadge type={album.release_type} />
                            </span>
                          )}
                          <div className={styles.musicActions}>
                            {artist.is_verified ? (
                              <StanboxPreviewButton album={album} artist={artist} />
                            ) : (
                              <AlbumPreviewButton
                                artistId={artist.artist_id}
                                albumName={album.album_name}
                              />
                            )}
                            <AlbumBuyButton album={album} artist={artist} />
                            {isLoggedIn && (
                              <FavoriteAlbumStar
                                artistId={artist.artist_id}
                                album={album}
                                isFavorited={isFav}
                                albumCount={myFavorites.albums.length}
                                onChange={refreshFavorites}
                              />
                            )}
                          </div>
                          <AlbumSongList album={album} artist={artist} />
                          {isLoggedIn && isFav && (
                            <AlbumSongPicker
                              artistId={artist.artist_id}
                              album={album}
                              songs={songs}
                              onChange={refreshFavorites}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Internet Archive bootleg concerts. Renders only when the
              artist has at least one recording — most catalog artists
              don't (200/96k coverage). Each card plays the full
              concert through PlayerBar via setQueue. */}
          {liveRecordings.length > 0 && (
            <div className={styles.box}>
              <header className={styles.boxHeader}>Live Recordings</header>
              <div className={styles.boxScroll}>
                <ul className={styles.recordingsList}>
                  {liveRecordings.map((rec) => {
                    const date = rec.recorded_date
                      ? new Date(rec.recorded_date).toLocaleDateString(
                          "en-US",
                          { year: "numeric", month: "short", day: "numeric" },
                        )
                      : "Unknown date";
                    const isLoading = loadingRecording === rec.recording_id;
                    return (
                      <li
                        key={rec.recording_id}
                        className={styles.recordingRow}
                      >
                        <button
                          type="button"
                          className={styles.recordingPlayBtn}
                          disabled={isLoading}
                          onClick={async () => {
                            setLoadingRecording(rec.recording_id);
                            try {
                              const res = await axiosInstance.get(
                                `/live-recordings/${rec.recording_id}/tracks`,
                              );
                              const { tracks, artist_name } = res.data || {};
                              if (!tracks || tracks.length === 0) return;
                              dispatch(
                                setQueue({
                                  // Anchor on (recording, index-within-set).
                                  // These tracks live only in Archive.org
                                  // metadata — no row of their own here — so
                                  // there is no post_id or track_id to use.
                                  // A synthetic post_id used to stand in, and
                                  // it broke commenting: PlayerBar sent it to
                                  // /song-comments where it failed the posts
                                  // foreign key.
                                  tracks: tracks.map((t, i) => ({
                                    live_recording_id: rec.recording_id,
                                    live_track_index: t.track_index ?? i,
                                    title: t.title,
                                    audio_url: t.stream_url,
                                    artist_name:
                                      artist_name || artist.artist_name,
                                    album_image_url: artist.image_url,
                                  })),
                                  startIndex: 0,
                                }),
                              );
                            } catch {
                              // No-op; the button just resets.
                            } finally {
                              setLoadingRecording(null);
                            }
                          }}
                          aria-label={`Play ${rec.venue || "live recording"}`}
                        >
                          {isLoading ? "…" : "▶"}
                        </button>
                        <div className={styles.recordingMeta}>
                          <span className={styles.recordingVenue}>
                            🎙 {rec.venue || "Live recording"}
                          </span>
                          <span className={styles.recordingDate}>{date}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}

          {/* Per-artist user music posts. Hidden when empty. Each row
              streams via PlayerBar (audio_url path) or pops out to the
              streaming platform (stream_url path). */}
          {artistMusicPosts.length > 0 && (
            <div className={styles.box}>
              <header className={styles.boxHeader}>Fan Music</header>
              <div className={styles.boxScroll}>
                <ul className={styles.musicList}>
                  {artistMusicPosts.map((post) => {
                    const hasAudio = !!post.audio_url;
                    return (
                      <li key={post.post_id} className={styles.musicRow}>
                        <button
                          type="button"
                          className={styles.musicPlayBtn}
                          disabled={!hasAudio && !post.stream_url}
                          onClick={() => {
                            if (hasAudio) {
                              dispatch(
                                setQueue({
                                  tracks: [
                                    {
                                      post_id: post.post_id,
                                      title: post.title || "Untitled",
                                      audio_url: post.audio_url,
                                      artist_name: artist.artist_name,
                                      album_image_url: artist.image_url,
                                    },
                                  ],
                                  startIndex: 0,
                                }),
                              );
                            } else if (post.stream_url) {
                              window.open(
                                post.stream_url,
                                "_blank",
                                "noopener,noreferrer",
                              );
                            }
                          }}
                          aria-label={`Play ${post.title || "post"}`}
                        >
                          {hasAudio ? "▶" : "↗"}
                        </button>
                        <div className={styles.musicInfo}>
                          <span className={styles.musicName}>
                            {post.title || "Untitled"}
                          </span>
                          <span className={styles.musicYear}>
                            @{post.username || "user"}
                            {post.platform ? ` · ${post.platform}` : ""}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}

          {/* Related Artists — "Fans Also Love" co-list picks, topped up with
              similar-sound artists when co-listing is sparse. Hidden when
              there's nothing at all. */}
          {relatedArtists.length > 0 && (
            <div className={styles.box}>
              <header className={styles.boxHeader}>{relatedTitle}</header>
              <div className={styles.boxScroll}>
                <ul className={styles.relatedList}>
                  {relatedArtists.map((rel) => (
                    <li key={rel.artist_id} className={styles.relatedRow}>
                      <button
                        type="button"
                        className={styles.relatedBtn}
                        onClick={() => navigate(`/artist/${rel.artist_id}`)}
                      >
                        <img
                          src={resolveImageUrl(
                            rel.image_url,
                            "https://via.placeholder.com/40?text=?",
                          )}
                          alt=""
                          className={styles.relatedAvatar}
                        />
                        <div className={styles.relatedMeta}>
                          <span className={styles.relatedName}>
                            {rel.artist_name}
                          </span>
                          {(rel.reason || rel.genre) && (
                            <span className={styles.relatedGenre}>
                              {rel.reason || rel.genre}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className={styles.box}>
            <header className={styles.boxHeader}>News / Events</header>
            <div className={styles.boxScroll}>
              {artistNews.length === 0 ? (
                <div className={styles.emptyState}>
                  <p>No news about {artist.artist_name} yet.</p>
                </div>
              ) : (
                <ul className={styles.newsList}>
                  {artistNews.map((post, idx) => (
                    <li key={post.post_id || idx} className={styles.newsRow}>
                      <span className={styles.newsBadge}>News</span>
                      <span className={styles.newsTitle}>
                        {post.preview || "—"}
                      </span>
                      <span className={styles.newsTime}>
                        {formatRelativeTime(post.tagged_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className={styles.eventsBlock}>
                <span className={styles.eventsSubHead}>Upcoming events</span>
                {artistEvents.length === 0 ? (
                  <p className={styles.emptyStateInline}>
                    No upcoming tour dates yet.
                  </p>
                ) : (
                  <ul className={styles.eventsList}>
                    {artistEvents.map((ev) => {
                      const when = ev.event_date
                        ? new Date(ev.event_date).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric", year: "numeric" },
                          )
                        : "TBA";
                      return (
                        <li key={ev.event_id} className={styles.eventRow}>
                          <span className={styles.eventDate}>{when}</span>
                          <div className={styles.eventMeta}>
                            <span className={styles.eventTitle}>
                              {ev.title}
                            </span>
                            {(ev.venue || ev.city) && (
                              <span className={styles.eventVenue}>
                                {[ev.venue, ev.city].filter(Boolean).join(" · ")}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {isOwner && (
                  <Link to="/events" className={styles.eventsCreateLink}>
                    Add a tour date →
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Bottom row: just NewMusicSection now that Rankings moved
          under Feed. Trending is a top-of-panel strip. */}
      <div className={styles.bottomRow}>
        <NewMusicSection
          isLoggedIn={isLoggedIn}
          upcomingReleases={upcomingReleases}
        />
      </div>

      {/* Persistent CTA — Top 20 + claim */}
      <div className={styles.ctaBar}>
        {!isLoggedIn ? (
          <Link to="/signup" className={styles.ctaPrimary}>
            Sign up to build your Top 20
          </Link>
        ) : inList ? (
          <div className={styles.ctaInList}>
            <span className={styles.ctaInListLabel}>
              In your Top 20
              {myEntry?.position ? ` — Your #${myEntry.position}` : ""}
            </span>
            <button
              type="button"
              className={styles.ctaSecondary}
              onClick={() => setShowPositionSelector(true)}
            >
              Change position
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.ctaPrimary}
            disabled={listFull}
            onClick={() => !listFull && setShowPositionSelector(true)}
          >
            {listFull ? "Your list is full" : "Add to your Top 20"}
          </button>
        )}

        {canClaim && (
          <button
            type="button"
            className={styles.claimBtn}
            onClick={() => setShowClaimModal(true)}
          >
            Is this you? Claim this profile
          </button>
        )}
        {claimPending && (
          <span className={styles.claimPending}>Claim pending review</span>
        )}
      </div>

        {showPositionSelector && (
          <PositionSelector
            profileList={profileList}
            onSelect={inList ? handleChangePosition : handlePositionSelect}
            onClose={() => setShowPositionSelector(false)}
          />
        )}

        {showClaimModal && (
          <ClaimArtistModal
            artist={artist}
            onClose={() => setShowClaimModal(false)}
          />
        )}

        {showGuestPrompt && (
          <GuestAddPrompt
            artist={artist}
            onClose={() => setShowGuestPrompt(false)}
          />
        )}

        {/* Multi-type post composer — text/photo/video/music in one
            modal. Reuses the existing UploadModal that the legacy
            /feed page wired up; orphaned when Feed moved into
            ArtistPanel. */}
        <UploadModal
          isOpen={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onPostCreated={handlePostCreated}
        />
      </div>

      {/* Guest-only conversion nudge. Bar spans full viewport width;
          "Join StanBox" button sits in the horizontal center so it
          reads as the visual anchor. */}
      {!isLoggedIn && <StickyCtaBar />}
    </div>
  );
};

export default ArtistPanel;

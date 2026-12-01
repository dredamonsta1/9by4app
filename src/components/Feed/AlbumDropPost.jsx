import React from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../../utils/imageUrl";
import { formatRelativeTime } from "../../utils/formatRelativeTime";
import ReleaseTypeBadge from "../ReleaseTypeBadge/ReleaseTypeBadge";
import StanboxPreviewButton from "../StanboxPreviewButton/StanboxPreviewButton";
import styles from "./AlbumDropPost.module.css";

const NOUN = { album: "album", ep: "EP", single: "single" };

// An artist's album drop in the feed (Story 49): the API sends these as
// post_type "album" when the feed is fetched with ?include=album.
//
// Shown to everyone, guests included. The preview plays without an account
// (GET /albums/:id/preview is public). Buying and adding to a Top 20 live on
// the artist page, which already handles the Top 20 gate, the buyer
// disclosure and the guest sign-up prompt, so the card links there rather
// than repeating that flow.
//
// No comments, delete or report here: those endpoints don't know the
// "album" post type. Blocking the artist hides these posts (server-side).
export default function AlbumDropPost({ post }) {
  const noun = NOUN[post.release_type] ?? "album";
  const artist = { artist_id: post.artist_id, artist_name: post.artist_name };
  const album = {
    album_id: post.album_id,
    album_name: post.album_name,
    album_image_url: post.album_image_url,
  };

  return (
    <li className={styles.row} aria-label={`${post.artist_name} dropped ${post.album_name}`}>
      <div className={styles.head}>
        <span className={styles.who}>
          <Link to={`/artist/${post.artist_id}`} className={styles.artist}>
            {post.artist_name}
          </Link>{" "}
          dropped a new {noun}
        </span>
        {post.is_fan_drop && <span className={styles.fanChip}>In your Top 20</span>}
        <span className={styles.time}>{formatRelativeTime(post.created_at)}</span>
      </div>

      <div className={styles.body}>
        <Link to={`/artist/${post.artist_id}`} className={styles.coverLink} tabIndex={-1} aria-hidden="true">
          <img
            src={resolveImageUrl(post.album_image_url, "https://via.placeholder.com/160?text=♪")}
            alt=""
            className={styles.cover}
          />
        </Link>
        <div className={styles.meta}>
          <span className={styles.title}>{post.album_name}</span>
          <span className={styles.sub}>
            {post.artist_name}
            <ReleaseTypeBadge type={post.release_type} />
          </span>
          <div className={styles.actions}>
            <StanboxPreviewButton album={album} artist={artist} />
            <Link to={`/artist/${post.artist_id}`} className={styles.viewLink}>
              View {noun}
            </Link>
          </div>
        </div>
      </div>
    </li>
  );
}

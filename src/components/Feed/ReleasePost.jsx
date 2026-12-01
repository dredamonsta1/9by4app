import React from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../../utils/imageUrl";
import StanboxPreviewButton from "../StanboxPreviewButton/StanboxPreviewButton";
import styles from "./ReleasePost.module.css";

const NOUN = { album: "album", ep: "EP", single: "single" };

const formatDay = (value) => {
  const day = typeof value === "string" ? value.slice(0, 10) : null;
  const d = day ? new Date(`${day}T12:00:00`) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

// A catalog new release in the feed (post_type "release", added on the web
// by mergeReleasesIntoFeed). Smaller than an artist's own drop on purpose:
// a drop is the artist talking; this is StanBox noting something came out.
// The preview falls back to a store clip when there's no StanBox audio.
export default function ReleasePost({ post }) {
  const noun = NOUN[post.release_type] ?? "album";
  return (
    <li className={styles.row} aria-label={`New ${noun}: ${post.album_name} by ${post.artist_name}`}>
      <Link to={`/artist/${post.artist_id}`} className={styles.thumbLink} tabIndex={-1} aria-hidden="true">
        <img
          src={resolveImageUrl(post.album_image_url, "https://via.placeholder.com/72?text=♪")}
          alt=""
          className={styles.thumb}
          loading="lazy"
        />
      </Link>
      <div className={styles.meta}>
        <span className={styles.kicker}>
          New {noun} · {formatDay(post.release_date)}
        </span>
        <span className={styles.title}>{post.album_name}</span>
        <Link to={`/artist/${post.artist_id}`} className={styles.artist}>
          {post.artist_name}
        </Link>
      </div>
      <div className={styles.actions}>
        <StanboxPreviewButton
          album={{ album_id: post.album_id, album_name: post.album_name, album_image_url: post.album_image_url }}
          artist={{ artist_id: post.artist_id, artist_name: post.artist_name }}
        />
        <Link to={`/artist/${post.artist_id}`} className={styles.viewLink}>
          View {noun}
        </Link>
      </div>
    </li>
  );
}

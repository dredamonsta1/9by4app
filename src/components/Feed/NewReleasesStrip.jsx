import React from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../../utils/imageUrl";
import ReleaseTypeBadge from "../ReleaseTypeBadge/ReleaseTypeBadge";
import styles from "./NewReleasesStrip.module.css";

const formatDay = (value) => {
  if (!value) return null;
  // release_date is a calendar day: read it at local noon, or it shows as
  // the day before west of Greenwich.
  const d = /^\d{4}-\d{2}-\d{2}/.test(value)
    ? new Date(`${value.slice(0, 10)}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

// New releases as one sideways-scrolling strip at the top of the feed
// (Story 49), from GET /albums/new-releases: artists' own StanBox drops first,
// then new albums and EPs from the catalog. It scrolls away with the posts,
// so releases don't take a post's place each. Hidden when there's nothing.
export default function NewReleasesStrip({ releases }) {
  if (!releases?.length) return null;
  return (
    <section className={styles.strip} aria-labelledby="feed-new-releases">
      <h3 id="feed-new-releases" className={styles.title}>
        New releases
      </h3>
      <ul className={styles.lane}>
        {releases.map((r) => (
          <li key={r.album_id} className={styles.tile}>
            <Link
              to={`/artist/${r.artist_id}`}
              className={styles.coverLink}
              aria-label={`${r.album_name} by ${r.artist_name}`}
            >
              <img
                src={resolveImageUrl(r.album_image_url, "https://via.placeholder.com/104?text=♪")}
                alt=""
                className={styles.cover}
                loading="lazy"
              />
              {r.on_stanbox && <span className={styles.onStanbox}>On StanBox</span>}
            </Link>
            <span className={styles.name} title={r.album_name}>
              {r.album_name}
            </span>
            <Link to={`/artist/${r.artist_id}`} className={styles.artist} tabIndex={-1}>
              {r.artist_name}
            </Link>
            <span className={styles.meta}>
              {formatDay(r.on_stanbox ? r.dropped_at : r.release_date) ?? r.year}
              <ReleaseTypeBadge type={r.release_type} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

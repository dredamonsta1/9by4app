import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../../utils/axiosInstance";
import { resolveImageUrl } from "../../utils/imageUrl";
import ReleaseTypeBadge from "../ReleaseTypeBadge/ReleaseTypeBadge";
import styles from "./NewReleasesRow.module.css";

const formatDate = (value) => {
  if (!value) return null;
  // release_date is a plain date ("2026-11-27"): read it as a calendar day,
  // not UTC midnight, or it shows as the day before west of Greenwich.
  const d = /^\d{4}-\d{2}-\d{2}/.test(value)
    ? new Date(`${value.slice(0, 10)}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

// The landing page's New releases row (Story 49), from GET
// /albums/new-releases: artists' own drops on StanBox first ("On StanBox"),
// then new albums and EPs from the catalog. Public, so guests see it too.
//
// Loading shows placeholder tiles so the page doesn't jump when the row
// arrives. An empty or failed response hides the row: nothing here is worth
// an error message on the landing page.
export default function NewReleasesRow() {
  const [releases, setReleases] = useState(null); // null = loading

  useEffect(() => {
    let cancelled = false;
    axiosInstance
      .get("/albums/new-releases")
      .then((res) => {
        if (!cancelled) setReleases(Array.isArray(res.data) ? res.data : []);
      })
      .catch(() => {
        if (!cancelled) setReleases([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (releases !== null && releases.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="new-releases-title">
      <h2 id="new-releases-title" className={styles.title}>
        New releases
      </h2>
      {releases === null ? (
        <div className={styles.lane} aria-busy="true" aria-label="Loading new releases">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`${styles.card} ${styles.skeleton}`} />
          ))}
        </div>
      ) : (
        <ul className={styles.lane}>
          {releases.map((r) => (
            <li key={r.album_id} className={styles.card}>
              <Link to={`/artist/${r.artist_id}`} className={styles.coverLink}>
                <img
                  src={resolveImageUrl(r.album_image_url, "https://via.placeholder.com/140?text=♪")}
                  alt={`${r.album_name} by ${r.artist_name}`}
                  className={styles.cover}
                  loading="lazy"
                />
                {r.on_stanbox && <span className={styles.onStanbox}>On StanBox</span>}
              </Link>
              <span className={styles.name} title={r.album_name}>
                {r.album_name}
              </span>
              <Link to={`/artist/${r.artist_id}`} className={styles.artist}>
                {r.artist_name}
              </Link>
              <span className={styles.meta}>
                {formatDate(r.on_stanbox ? r.dropped_at : r.release_date) ?? r.year}
                <ReleaseTypeBadge type={r.release_type} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

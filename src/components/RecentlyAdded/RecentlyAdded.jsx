import React, { useEffect, useState } from "react";
import axiosInstance from "../../utils/axiosInstance";
import { resolveImageUrl } from "../../utils/imageUrl";
import styles from "./RecentlyAdded.module.css";

// Story 13: the newest artists on StanBox, as a shelf like "Most added this
// week". A new artist has no clout, so the ranking files them in the A-Z
// tail behind 112k others; this is how browsing reaches them. Renders
// nothing when the request fails or there's no one to show.

const RecentlyAdded = ({ onArtistClick, className }) => {
  const [artists, setArtists] = useState([]);

  useEffect(() => {
    axiosInstance
      .get("/artists/recent")
      .then((res) => setArtists(Array.isArray(res.data) ? res.data : []))
      .catch(() => setArtists([]));
  }, []);

  if (artists.length === 0) return null;

  return (
    // The page's box style comes in as className, so no empty box is left
    // behind when there's nothing to show.
    <section className={`${styles.shelf} ${className ?? ""}`} aria-label="Recently added">
      <div className={styles.shelfHeader}>
        <span className={styles.label}>Recently added</span>
        <span className={styles.hint}>New to StanBox. Add them to your Top 20 to rank them.</span>
      </div>
      <div className={styles.track}>
        {artists.map((artist) => (
          <button
            key={artist.artist_id}
            type="button"
            className={styles.card}
            onClick={() => onArtistClick(artist)}
          >
            <div className={styles.imgWrap}>
              <img
                src={resolveImageUrl(artist.image_url, "https://via.placeholder.com/72?text=?")}
                alt=""
                className={styles.img}
                loading="lazy"
              />
              <span className={styles.newChip}>New</span>
            </div>
            <span className={styles.name}>{artist.artist_name}</span>
          </button>
        ))}
      </div>
    </section>
  );
};

export default RecentlyAdded;

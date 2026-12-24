import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../../utils/imageUrl";
import { showPublicCount } from "../../utils/publicCounts";
import styles from "./RankingsRest.module.css";

// The landing ranking after the wheel: #21 onward, as a quiet list
// (design reference: "Studio Seven Agency Archive" on recent.design).
//
// - The names scroll inside one fixed-height box, so what sits below the
//   list on the page (Most added, the feed) stays a short scroll away.
// - Ranked means having clout. Everyone at 0 is tied and the API orders
//   ties by name, so past the last artist with clout the order is only
//   A-Z: those rows get no number and sit under a "Not ranked yet" break.
// - The next page loads when the end of the list nears the bottom of the box.
// - Hovering (or focusing) a row floats the artist's photo over the box.
//   Phones have no hover: the first tap previews, an "Open" link appears.

const pad = (n) => String(n).padStart(2, "0");
const art = (a) => resolveImageUrl(a.image_url, null);
const place = (a) => a.region || a.state || a.country || null;
export const isRanked = (a) => Number(a.count) > 0;

/**
 * @param artists      rows after the wheel, each with its real `position`
 * @param title        heading
 * @param onAdd        (artist) add to the viewer's Top 20
 * @param inList       Set of artist ids already in the viewer's Top 20
 * @param onNeedMore   load the next page
 * @param hasMore      more pages exist
 * @param loadingMore  a page is loading
 */
export default function RankingsRest({ artists, title, onAdd, inList, onNeedMore, hasMore, loadingMore }) {
  const [focused, setFocused] = useState(null);
  const scrollRef = useRef(null);
  const endRef = useRef(null);

  const firstUnranked = artists.findIndex((a) => !isRanked(a));
  const rankedCount = firstUnranked === -1 ? artists.length : firstUnranked;

  useEffect(() => {
    const el = endRef.current;
    if (!el || !onNeedMore || !hasMore || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onNeedMore();
      },
      { root: scrollRef.current, rootMargin: "400px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [onNeedMore, hasMore, artists.length]);

  if (artists.length === 0) return null;

  return (
    <section className={styles.page} aria-label={title}>
      <header className={styles.header}>
        <h2 className={styles.title}>
          {title} {rankedCount > 0 && <sup className={styles.count}>{rankedCount} ranked</sup>}
        </h2>
      </header>

      <div className={styles.body} onMouseLeave={() => setFocused(null)}>
        <div ref={scrollRef} className={styles.scroller} data-testid="rankings-rest-scroller">
          <ol className={focused != null ? styles.listDimmed : styles.list}>
            {artists.map((a, i) => {
              const added = inList?.has(a.artist_id);
              return (
                <React.Fragment key={a.artist_id}>
                  {i === firstUnranked && (
                    <li className={styles.divider}>
                      <span>Not ranked yet</span>
                      <span className={styles.dividerNote}>A–Z · add them to your Top 20 to rank them</span>
                    </li>
                  )}
                  <li className={focused === i ? styles.rowOn : styles.row} onMouseEnter={() => setFocused(i)}>
                    <Link
                      to={`/artist/${a.artist_id}`}
                      className={styles.rowLink}
                      onFocus={() => setFocused(i)}
                      onClick={(e) => {
                        // Touch: the first tap previews instead of navigating.
                        if (window.matchMedia?.("(hover: none)").matches && focused !== i) {
                          e.preventDefault();
                          setFocused(i);
                        }
                      }}
                    >
                      <span className={styles.rank}>{isRanked(a) && a.position ? pad(a.position) : ""}</span>
                      <span className={styles.name}>{a.artist_name}</span>
                      <span className={styles.meta}>
                        {[a.genre?.split(" / ")[0], place(a)].filter(Boolean).join(", ")}
                        {showPublicCount(a.count) && (
                          <>
                            <span className={styles.dot} aria-hidden="true">•</span>
                            {a.count} clout
                          </>
                        )}
                      </span>
                    </Link>
                    {onAdd && (
                      <button
                        type="button"
                        className={styles.addBtn}
                        onClick={() => onAdd(a)}
                        disabled={added}
                        aria-label={added ? `${a.artist_name} is in your Top 20` : `Add ${a.artist_name} to your Top 20`}
                      >
                        {added ? "✓" : "+"}
                      </button>
                    )}
                    {focused === i && (
                      <Link to={`/artist/${a.artist_id}`} className={styles.openTouch}>
                        Open {a.artist_name} →
                      </Link>
                    )}
                  </li>
                </React.Fragment>
              );
            })}
          </ol>
          {onNeedMore && (
            <p ref={endRef} className={styles.note} aria-live="polite">
              {loadingMore ? "Loading more…" : hasMore ? "" : "That's everyone."}
            </p>
          )}
        </div>

        <div className={styles.previewWrap} aria-hidden="true">
          {/* Only the photos near the focused row: the list can run to
              thousands, and every <img> here sits over the box. */}
          {artists.map((a, i) =>
            focused == null || Math.abs(i - focused) > 2 || !art(a) ? null : (
              <img
                key={a.artist_id}
                src={art(a)}
                alt=""
                className={focused === i ? styles.previewOn : styles.preview}
                style={{ "--tilt": `${((i % 5) - 2) * 1.5}deg` }}
              />
            )
          )}
        </div>
      </div>
    </section>
  );
}

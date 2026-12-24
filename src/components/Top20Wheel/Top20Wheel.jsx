import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveImageUrl } from "../../utils/imageUrl";
import { showPublicCount } from "../../utils/publicCounts";
import styles from "./Top20Wheel.module.css";

// The top 20 of the landing ranking as a curved, rotating wheel of covers
// (design reference: "Creative Reference Library" on recent.design). The
// rest of the ranking continues below it in RankingsRest.
//
// Turn it with the arrows, sideways trackpad swipes, drag / swipe, or the
// keyboard; clicking a cover brings it to the front, clicking the front
// cover opens that artist. Vertical scrolling is left to the page. With
// reduced motion on, it's a still ranked grid instead.

const pad = (n) => String(n).padStart(2, "0");

const artFor = (a) =>
  resolveImageUrl(a.image_url, `https://via.placeholder.com/400?text=${encodeURIComponent(a.artist_name[0])}`);

const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq?.addEventListener) return undefined;
    const on = (e) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
};

/** Signed shortest distance from `active` to `i` around a ring of n. */
export const ringDelta = (i, active, n) => {
  let d = (i - active) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
};

/**
 * @param artists          ranked artists; the first 20 by `position` are used
 * @param title            small label above the headline
 * @param activeId         artist to bring to the front (the open artist)
 * @param onActiveChange   (artist) the viewer turned the wheel to this one
 * @param onOpen           (artist) the viewer clicked the front cover
 * @param onAdd            (artist) add to the viewer's Top 20
 * @param inList           Set of artist ids already in the viewer's Top 20
 */
export default function Top20Wheel({ artists, title, activeId, onActiveChange, onOpen, onAdd, inList }) {
  const reduced = usePrefersReducedMotion();
  const list = useMemo(
    () => [...artists].sort((a, b) => (a.position ?? 99) - (b.position ?? 99)).slice(0, 20),
    [artists]
  );
  const n = list.length;
  const [active, setActive] = useState(() => {
    const i = list.findIndex((a) => a.artist_id === activeId);
    return i >= 0 ? i : 0;
  });

  // Follow the page: when another artist is opened (a list row, search),
  // turn to them if they're on the wheel.
  useEffect(() => {
    const i = list.findIndex((a) => a.artist_id === activeId);
    if (i >= 0) setActive(i);
  }, [activeId, list]);

  // A new list (another filter) can be shorter than the old position.
  useEffect(() => {
    if (active >= n && n > 0) setActive(0);
  }, [active, n]);

  // Report only the turns the viewer made, not the ones following the page.
  const userTurned = useRef(false);
  useEffect(() => {
    if (!userTurned.current) return;
    userTurned.current = false;
    if (list[active]) onActiveChange?.(list[active]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const turnTo = useCallback((i) => {
    userTurned.current = true;
    setActive(i);
  }, []);
  const go = useCallback(
    (delta) => {
      userTurned.current = true;
      setActive((a) => (((a + delta) % n) + n) % n);
    },
    [n]
  );

  const step = n > 0 ? 360 / n : 0;
  // The ring's circumference has to fit every cover with a gap, or the
  // neighbours overlap: radius = n x card x 1.2 / 2pi.
  const radiusFactor = Math.max(1.6, (n * 1.2) / (2 * Math.PI));

  // Sideways trackpad swipes turn it, one step per gesture burst; vertical
  // scrolling stays with the page.
  const wheelLock = useRef(0);
  const onWheel = (e) => {
    const now = Date.now();
    if (now - wheelLock.current < 280) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 8) return;
    wheelLock.current = now;
    go(e.deltaX > 0 ? 1 : -1);
  };

  // Drag / swipe: one step per 60px of travel.
  const drag = useRef(null);
  const onPointerDown = (e) => {
    drag.current = { x: e.clientX, moved: false };
  };
  const onPointerMove = (e) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) >= 60) {
      go(dx < 0 ? 1 : -1);
      drag.current = { x: e.clientX, moved: true };
    }
  };
  const onPointerUp = () => {
    // Let the click that ends a drag see `moved` first.
    setTimeout(() => {
      drag.current = null;
    }, 0);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    if (e.key === "Home") { e.preventDefault(); turnTo(0); }
    if (e.key === "End") { e.preventDefault(); turnTo(n - 1); }
    if (e.key === "Enter" && list[active]) { e.preventDefault(); onOpen?.(list[active]); }
  };

  if (n === 0) return <p className={styles.empty}>No ranked artists here yet.</p>;

  const current = list[Math.min(active, n - 1)];
  const rank = current.position ?? active + 1;
  const added = inList?.has(current.artist_id);

  if (reduced) {
    return (
      <section className={styles.still} aria-label={title || "Top 20"}>
        <ol className={styles.grid}>
          {list.map((a, i) => (
            <li key={a.artist_id} className={i === 0 ? styles.gridTop : styles.gridItem}>
              <button type="button" className={styles.gridBtn} onClick={() => onOpen?.(a)}>
                <img src={artFor(a)} alt="" className={styles.gridArt} loading="lazy" />
                <span className={i === 0 ? styles.rankTop : styles.rank}>#{pad(a.position ?? i + 1)}</span>
                <span className={styles.gridName}>{a.artist_name}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <section
      className={styles.stage}
      style={{ "--radius": `calc(var(--card) * ${radiusFactor.toFixed(3)})` }}
      aria-roledescription="carousel"
      aria-label={title || "Top 20"}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onWheel={onWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      <div className={styles.headline} aria-live="polite">
        {title && <span className={styles.meta}>{title}</span>}
        <span className={rank === 1 ? styles.bigRankTop : styles.bigRank}>#{pad(rank)}</span>
        <h2 className={styles.bigName}>{current.artist_name}</h2>
        <span className={styles.meta}>
          {[current.genre?.split(" / ")[0], showPublicCount(current.count) && `${current.count} clout`]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      <div className={styles.viewport}>
        <ul
          className={styles.ring}
          style={{ transform: `translateZ(calc(var(--radius) * -1)) rotateY(${-active * step}deg)` }}
        >
          {list.map((a, i) => {
            const d = Math.abs(ringDelta(i, active, n));
            const front = d === 0;
            return (
              <li
                key={a.artist_id}
                className={front ? styles.itemFront : styles.item}
                style={{
                  transform: `rotateY(${i * step}deg) translateZ(var(--radius))`,
                  opacity: Math.max(0, 1 - d / (n / 3.2)),
                  zIndex: n - d,
                }}
                aria-hidden={d > 3}
              >
                <button
                  type="button"
                  className={styles.cover}
                  onClick={() => {
                    if (drag.current?.moved) return;
                    if (front) onOpen?.(a);
                    else turnTo(i);
                  }}
                  tabIndex={-1}
                  aria-label={front ? `Open ${a.artist_name}` : `#${a.position ?? i + 1} ${a.artist_name}`}
                >
                  <img src={artFor(a)} alt="" draggable={false} className={styles.art} />
                  {(a.position ?? i + 1) === 1 && <span className={styles.crown}>#1</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className={styles.controls}>
        <button type="button" className={styles.arrow} onClick={() => go(-1)} aria-label="Previous artist">
          ←
        </button>
        <span className={styles.counter}>
          {pad(active + 1)} / {pad(n)}
        </span>
        <button type="button" className={styles.arrow} onClick={() => go(1)} aria-label="Next artist">
          →
        </button>
        {onAdd && (
          <button
            type="button"
            className={styles.addBtn}
            onClick={() => onAdd(current)}
            disabled={added}
          >
            {added ? "✓ In your Top 20" : "+ Add to your Top 20"}
          </button>
        )}
      </div>
    </section>
  );
}

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import Top20Wheel from "../Top20Wheel/Top20Wheel";
import RankingsRest from "../RankingsRest/RankingsRest";
import styles from "./LandingRankings.module.css";

// The landing ranking as one list in two parts: #1-20 on the wheel, #21
// onward in the list below it. The filter pills drive both, since both
// read the same `artists`.
//
// Turning the wheel opens the artist in front, but only once it stops
// (SETTLE_MS), so a fast spin doesn't load every artist it passes.

export const SETTLE_MS = 350;

export default function LandingRankings({
  artists,
  filterLabel,
  activeId,
  onSelect,
  onAdd,
  inList,
  onNeedMore,
  hasMore,
  loadingMore,
}) {
  const ranked = useMemo(() => artists.map((a, i) => ({ ...a, position: i + 1 })), [artists]);
  const top20 = useMemo(() => ranked.slice(0, 20), [ranked]);
  const rest = useMemo(() => ranked.slice(20), [ranked]);

  const settle = useRef(null);
  useEffect(() => () => clearTimeout(settle.current), []);
  const onWheelTurn = useCallback(
    (a) => {
      clearTimeout(settle.current);
      // Replace, not push: spinning shouldn't fill the Back button.
      settle.current = setTimeout(() => onSelect(a, { replace: true }), SETTLE_MS);
    },
    [onSelect]
  );
  const openNow = useCallback(
    (a) => {
      clearTimeout(settle.current);
      onSelect(a);
    },
    [onSelect]
  );

  if (artists.length === 0) return null;

  return (
    <>
      <Top20Wheel
        // A new filter is a new wheel, starting at its own #1.
        key={filterLabel || "all"}
        title={filterLabel ? `Top 20 · ${filterLabel}` : "Top 20 on StanBox"}
        artists={top20}
        activeId={activeId}
        onActiveChange={onWheelTurn}
        onOpen={openNow}
        onAdd={onAdd}
        inList={inList}
      />
      <div className={styles.restWrap}>
      <RankingsRest
        title={filterLabel ? `21 and up · ${filterLabel}` : "21 and up"}
        artists={rest}
        onAdd={onAdd}
        inList={inList}
        onNeedMore={onNeedMore}
        hasMore={hasMore}
        loadingMore={loadingMore}
      />
      </div>
    </>
  );
}

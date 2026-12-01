import { useCallback, useEffect, useState } from "react";
import { fetchLyricSongs, fetchLyricsPage, fetchRecentBars } from "../utils/lyricsApi";

// Story 50 hooks: each returns { data, loading, error } plus a reload.

/** Songs fans can annotate, searched as the user types (debounced). */
export function useLyricSongs(query, { delayMs = 250 } = {}) {
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const rows = await fetchLyricSongs(query.trim());
        if (!cancelled) {
          setSongs(rows);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Couldn't load songs.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, delayMs]);

  return { songs, loading, error };
}

/** One song's lyrics page: lines, annotations per line, detached notes. */
export function useLyricsPage(trackId) {
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!trackId) return;
    setLoading(true);
    try {
      setPage(await fetchLyricsPage(trackId));
      setError(null);
    } catch (err) {
      setError(err.response?.status === 404 ? "Song not found." : "Couldn't load the lyrics.");
    } finally {
      setLoading(false);
    }
  }, [trackId]);

  useEffect(() => {
    load();
  }, [load]);

  return { page, setPage, loading, error, reload: load };
}

/** Newest annotations across all songs: the #bars view. */
export function useRecentBars(limit = 30) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await fetchRecentBars(limit);
        if (!cancelled) setItems(rows);
      } catch {
        if (!cancelled) setError("Couldn't load #bars.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [limit]);

  return { items, setItems, loading, error };
}

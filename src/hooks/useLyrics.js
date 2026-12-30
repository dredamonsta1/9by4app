import { useCallback, useEffect, useState } from "react";
import {
  fetchArtistSongs,
  fetchLyricsPage,
  fetchPrompt,
  fetchPrompts,
  fetchRecentBars,
  searchArtistsByName,
} from "../utils/lyricsApi";

// Story 50 hooks: each returns { data, loading, error } plus a reload.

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

/**
 * Debounced search with { items, loading, error }. `fetcher(query)` runs
 * after the user stops typing; nothing runs while `enabled` is false.
 */
function useDebouncedSearch(fetcher, query, { delayMs = 250, enabled = true, errorText }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const rows = await fetcher(query.trim());
        if (!cancelled) {
          setItems(rows);
          setError(null);
        }
      } catch {
        if (!cancelled) setError(errorText);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [fetcher, query, delayMs, enabled, errorText]);

  return { items, loading, error };
}

/** Artists matching the query (2+ characters), for the breakdown song picker. */
export function useArtistSearch(query) {
  return useDebouncedSearch(searchArtistsByName, query, {
    enabled: query.trim().length >= 2,
    errorText: "Couldn't search artists.",
  });
}

/** Any of one artist's songs, filtered by title. */
export function useArtistSongs(artistId, query) {
  const fetcher = useCallback((q) => fetchArtistSongs(artistId, q), [artistId]);
  return useDebouncedSearch(fetcher, query, { enabled: !!artistId, errorText: "Couldn't load songs." });
}

/** Bar of the week prompts; `scheduled` (admin) includes ones not posted yet. */
export function usePrompts({ scheduled = false, enabled = true } = {}) {
  const [prompts, setPrompts] = useState([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      setPrompts(await fetchPrompts({ scheduled }));
      setError(null);
    } catch {
      setError("Couldn't load prompts.");
    } finally {
      setLoading(false);
    }
  }, [scheduled, enabled]);

  useEffect(() => {
    load();
  }, [load]);

  return { prompts, loading, error, reload: load };
}

/** One prompt with its entries, most votes first. */
export function usePrompt(id) {
  const [prompt, setPrompt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      setPrompt(await fetchPrompt(id));
      setError(null);
    } catch (err) {
      setError(err.response?.status === 404 ? "Prompt not found." : "Couldn't load the prompt.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return { prompt, loading, error, reload: load };
}

import { useCallback, useEffect, useState } from "react";
import { fetchGroups } from "../utils/groupsApi";

export const GROUPS_POLL_MS = 15000;

/**
 * Your groups, refreshed every 15 seconds while the tab is visible (like the
 * direct messages list). `unread` is the total across them.
 */
export default function useGroups() {
  const [groups, setGroups] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setGroups(await fetchGroups());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, GROUPS_POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const unread = groups.reduce((n, g) => n + (g.unread_count || 0), 0);
  return { groups, loaded, error, unread, refresh };
}

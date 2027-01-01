import { useCallback, useEffect, useState } from "react";
import { applyTheme, resolveTheme, saveChoice, storedChoice } from "../utils/theme";

const LIGHT_QUERY = "(prefers-color-scheme: light)";

const prefersLight = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(LIGHT_QUERY).matches
    : false;

/** The person's theme choice, kept applied to the page. System follows the
 *  phone or browser live, so switching the OS to light flips the site too. */
export default function useTheme() {
  const [choice, setChoiceState] = useState(storedChoice);
  const [systemLight, setSystemLight] = useState(prefersLight);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(LIGHT_QUERY);
    const onChange = (e) => setSystemLight(e.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);

  const theme = resolveTheme(choice, systemLight);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setChoice = useCallback((next) => {
    saveChoice(next);
    setChoiceState(next);
  }, []);

  return { choice, theme, setChoice };
}

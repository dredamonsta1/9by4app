import React from "react";
import useTheme from "../../hooks/useTheme";
import { lightModeEnabled, nextChoice } from "../../utils/theme";
import styles from "./ThemeToggle.module.css";

const ICON = { system: "◐", light: "☀", dark: "☾" };
const LABEL = { system: "System", light: "Light", dark: "Dark" };

/** One button that steps System → Light → Dark. Hidden while light mode is
 *  switched off (VITE_LIGHT_MODE). */
export default function ThemeToggle() {
  const { choice, setChoice } = useTheme();
  if (!lightModeEnabled()) return null;
  const next = nextChoice(choice);
  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={() => setChoice(next)}
      aria-label={`Theme: ${LABEL[choice]}. Switch to ${LABEL[next]}`}
      title={`Theme: ${LABEL[choice]}`}
    >
      <span aria-hidden="true">{ICON[choice]}</span>
      <span className={styles.label}>{LABEL[choice]}</span>
    </button>
  );
}

import React from "react";
import styles from "./AppStoreBadge.module.css";

// The iOS app went live on the US App Store on 2026-12-29.
export const APP_STORE_ID = "6834952876";
export const APP_STORE_URL = `https://apps.apple.com/us/app/stanbox/id${APP_STORE_ID}`;

// Apple's official badge, served by Apple's marketing tools. Their guidelines
// say to use it unchanged, at least 40px tall, with clear space around it.
const BADGE_SRC =
  "https://toolbox.marketingtools.apple.com/api/v2/badges/download-on-the-app-store/black/en-us";

const isAndroid = () =>
  typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent || "");

/**
 * "Download on the App Store" badge linking to StanBox's listing. Hidden on
 * Android, where it can't be used. Desktop keeps it: people send the link to
 * their phone. The app is US-only, so elsewhere the App Store says it isn't
 * available.
 */
export default function AppStoreBadge({ className = "" }) {
  if (isAndroid()) return null;
  return (
    <a
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`${styles.badge} ${className}`.trim()}
    >
      <img src={BADGE_SRC} alt="Download StanBox on the App Store" height="40" />
    </a>
  );
}

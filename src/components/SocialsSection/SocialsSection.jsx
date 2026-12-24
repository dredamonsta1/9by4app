import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axiosInstance from "../../utils/axiosInstance";
import { goToExternal } from "../../utils/goToExternal";
import styles from "./SocialsSection.module.css";

// Story 53, phase 1: a verified artist connects their social accounts
// through SoloSocial, so StanBox can later post their releases there.
// Renders nothing while the server has the feature switched off.

const PLATFORM_NAMES = {
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
  twitter: "X",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  threads: "Threads",
  pinterest: "Pinterest",
  bluesky: "Bluesky",
};

const platformName = (p) => PLATFORM_NAMES[String(p).toLowerCase()] ?? p;

const RETURN_NOTICES = {
  done: "Your socials are connected.",
  cancelled: "Connecting was cancelled. Nothing changed.",
};

const SocialsSection = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [socials, setSocials] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState(null);
  const [notice, setNotice] = useState(null);

  const fetchSocials = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/artists/me/socials");
      setSocials(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Couldn't load your socials.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Once on mount: load, and read (then clear) the param SoloSocial adds
  // when it sends the artist back, so a refresh doesn't repeat the notice.
  useEffect(() => {
    const back = searchParams.get("solosocial_connect");
    if (back) {
      setNotice(RETURN_NOTICES[back] ?? null);
      const next = new URLSearchParams(searchParams);
      next.delete("solosocial_connect");
      setSearchParams(next, { replace: true });
    }
    fetchSocials();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConnect = async () => {
    setConnecting(true);
    setConnectError(null);
    try {
      const res = await axiosInstance.post("/artists/me/socials/connect");
      const url = res.data?.url;
      if (!url) throw new Error("No connect link returned.");
      goToExternal(url);
    } catch (err) {
      setConnectError(err.response?.data?.message || "Couldn't open SoloSocial. Try again.");
      setConnecting(false);
    }
  };

  if (loading) {
    return (
      <section className={styles.section} aria-labelledby="socials-title">
        <h2 id="socials-title" className={styles.title}>Your socials</h2>
        <p className={styles.muted}>Loading…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className={styles.section} aria-labelledby="socials-title">
        <h2 id="socials-title" className={styles.title}>Your socials</h2>
        <p className={styles.error}>{error}</p>
        <button type="button" className={styles.linkBtn} onClick={fetchSocials}>
          Try again
        </button>
      </section>
    );
  }

  if (!socials?.enabled) return null;

  const accounts = socials.accounts ?? [];
  const suspended = socials.status === "suspended";

  return (
    <section className={styles.section} aria-labelledby="socials-title">
      <h2 id="socials-title" className={styles.title}>Your socials</h2>
      {notice && <p className={styles.notice} role="status">{notice}</p>}

      {suspended ? (
        <p className={styles.help}>
          Social posting is paused on your account. Contact support to turn it back on.
        </p>
      ) : (
        <>
          {accounts.length > 0 ? (
            <ul className={styles.accounts} aria-label="Connected accounts">
              {accounts.map((a) => (
                <li key={a.id} className={styles.account}>
                  <span className={styles.platform}>{platformName(a.platform)}</span>
                  <span className={styles.username}>@{a.username}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.help}>
              Connect your social accounts so you can promote your releases on them
              from stanbox. Nothing is ever posted without you approving it first.
            </p>
          )}
          {connectError && <p className={styles.error}>{connectError}</p>}
          <button
            type="button"
            className={accounts.length > 0 ? styles.linkBtn : styles.primaryBtn}
            onClick={handleConnect}
            disabled={connecting}
          >
            {connecting
              ? "Opening SoloSocial…"
              : accounts.length > 0
              ? "Connect another account"
              : "Connect your socials →"}
          </button>
        </>
      )}
    </section>
  );
};

export default SocialsSection;

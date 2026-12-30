// src/components/Admin/AdminDashboard.jsx
import React, { useState, useEffect } from "react";
import axiosInstance from "../../utils/axiosInstance";
import { Link } from "react-router-dom";
import styles from "./AdminDashboard.module.css";
import WaitlistManager from "../../components/Admin/WaitlistManager.jsx";
import SecretListManager from "../../components/Admin/SecretListManager.jsx";
import AgentManager from "../../components/Admin/AgentManager.jsx";
import UserAudit from "../../components/Admin/UserAudit.jsx";
import ArtistLinkages from "../../components/Admin/ArtistLinkages.jsx";
import AlbumCommerce from "../../components/Admin/AlbumCommerce.jsx";
import GlobalSettings from "../../components/Admin/GlobalSettings.jsx";
import RevenueSplit from "../../components/Admin/RevenueSplit.jsx";
import ModerationQueue from "../../components/Admin/ModerationQueue.jsx";
import ReportsQueue from "../../components/Admin/ReportsQueue.jsx";
import JobHealth from "../../components/Admin/JobHealth.jsx";
import SignupSources from "../../components/Admin/SignupSources.jsx";
import BarPrompts from "../../components/Admin/BarPrompts.jsx";
import TriviaReview from "../../components/Admin/TriviaReview.jsx";

const AdminDashboard = () => {
  const [apiStatus, setApiStatus] = useState({ music: "checking..." });
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [reportCount, setReportCount] = useState(0);

  const [stats, setStats] = useState({
    total_users: 0,
    pending_waitlist: 0,
    total_posts: 0,
    total_artists: 0,
    artists_with_image: 0,
    artists_with_albums: 0,
    total_albums: 0,
    albums_with_cover: 0,
    enriched_last_hour: 0,
    enriched_last_24h: 0,
  });
  const [loading, setLoading] = useState(true);

  const pct = (num, den) => {
    if (!den) return "0";
    return ((Number(num) / Number(den)) * 100).toFixed(1);
  };

  const checkHealth = async () => {
    try {
      await axiosInstance.get("/music/upcoming");
      setApiStatus({ music: "Healthy" });
    } catch (e) {
      setApiStatus({ music: "Down" });
    }
  };

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await axiosInstance.get("/admin/stats");
        setStats(res.data);
      } catch (err) {
        console.error("Stats fetch failed");
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, []);

  useEffect(() => {
    checkHealth();
  }, []);
  if (loading)
    return <div className={styles.loader}>Accessing Control Room...</div>;

  return (
    <>
      <div className={styles.container}>
        <section className={styles.healthCheck}>
          <h2>API Health</h2>
          <div
            className={
              apiStatus.music === "Healthy" ? styles.green : styles.red
            }
          >
            Spotify/MB Aggregator: {apiStatus.music}
          </div>
        </section>

        {/* Story 48 round 2: strangers' saved lists once signup is invite-only. */}
        <section className={styles.waitlistSection}>
          <h2>Secret Waitlist</h2>
          <SecretListManager />
        </section>

        <section className={styles.waitlistSection}>
          <h2>Recent Waitlist Signups</h2>
          {/* Map your waitlist data here with an 'Approve' button */}
          <WaitlistManager />
        </section>
      </div>

      <div className={styles.adminContainer}>
        <header className={styles.header}>
          <h1>stanbox Control Room</h1>
          <p>Platform health and user management.</p>
        </header>

        <div className={styles.statGrid}>
          <div className={styles.statCard}>
            <h3>Total Creators</h3>
            <p className={styles.statNumber}>{stats.total_users}</p>
          </div>

          <Link
            to="/admin/waitlist"
            className={`${styles.statCard} ${styles.interactiveCard}`}
          >
            <h3>Pending Waitlist</h3>
            <p className={styles.statNumber} style={{ color: "#00e676" }}>
              {stats.pending_waitlist}
            </p>
            <span className={styles.actionHint}>Review Invites →</span>
          </Link>

          <div className={styles.statCard}>
            <h3>Content Pieces</h3>
            <p className={styles.statNumber}>{stats.total_posts}</p>
          </div>
        </div>

        <section className={styles.quickActions}>
          <h2>Management Tools</h2>
          <div className={styles.toolGrid}>
            <Link to="/admin/waitlist" className={styles.toolBtn}>
              Manage Waitlist
            </Link>
            <Link to="/agents/register" className={styles.toolBtn}>
              Register Agent
            </Link>
          </div>
        </section>

        <section className={styles.quickActions}>
          <h2>Catalog Coverage</h2>
          <div className={styles.statGrid}>
            <div className={styles.statCard}>
              <h3>Total Artists</h3>
              <p className={styles.statNumber}>
                {Number(stats.total_artists).toLocaleString()}
              </p>
            </div>
            <div className={styles.statCard}>
              <h3>Artists w/ Image</h3>
              <p className={styles.statNumber}>
                {Number(stats.artists_with_image).toLocaleString()}
              </p>
              <span className={styles.actionHint}>
                {pct(stats.artists_with_image, stats.total_artists)}% of catalog
              </span>
            </div>
            <div className={styles.statCard}>
              <h3>Artists w/ Albums</h3>
              <p className={styles.statNumber}>
                {Number(stats.artists_with_albums).toLocaleString()}
              </p>
              <span className={styles.actionHint}>
                {pct(stats.artists_with_albums, stats.total_artists)}% of catalog
              </span>
            </div>
            <div className={styles.statCard}>
              <h3>Total Albums</h3>
              <p className={styles.statNumber}>
                {Number(stats.total_albums).toLocaleString()}
              </p>
              <span className={styles.actionHint}>
                {Number(stats.albums_with_cover).toLocaleString()} with cover
                ({pct(stats.albums_with_cover, stats.total_albums)}%)
              </span>
            </div>
            <div className={styles.statCard}>
              <h3>Enriched (1h)</h3>
              <p className={styles.statNumber}>
                {Number(stats.enriched_last_hour).toLocaleString()}
              </p>
              <span className={styles.actionHint}>
                {Number(stats.enriched_last_24h).toLocaleString()} in last 24h
              </span>
            </div>
          </div>
        </section>
      </div>
      <div className={styles.adminContainer}>
        <section className={styles.quickActions}>
          <h2>Reports{reportCount > 0 ? ` (${reportCount})` : ""}</h2>
          <ReportsQueue onCountChange={setReportCount} />
        </section>

        <section className={styles.quickActions}>
          <h2>Signups</h2>
          <SignupSources />
        </section>

        <section className={styles.quickActions} id="daily-trivia">
          <h2>Daily Trivia</h2>
          <TriviaReview />
        </section>

        <section className={styles.quickActions} id="bar-of-the-week">
          <h2>Bar of the Week</h2>
          <BarPrompts />
        </section>

        {/* Story 43: Gemini and scheduled-job health; the "AI is down" email points here. */}
        <section className={styles.quickActions} id="job-health">
          <h2>Job Health</h2>
          <JobHealth />
        </section>

        <section className={styles.quickActions}>
          <h2>User Audit</h2>
          <UserAudit />
        </section>

        <section className={styles.quickActions}>
          <h2>Artist Linkages</h2>
          <ArtistLinkages />
        </section>

        <section className={styles.quickActions}>
          <h2>Album Commerce</h2>
          <AlbumCommerce />
        </section>

        <section className={styles.quickActions}>
          <h2>Revenue Split</h2>
          <RevenueSplit />
        </section>

        <section className={styles.quickActions}>
          <h2>Global Settings</h2>
          <GlobalSettings />
        </section>

        <section className={styles.quickActions}>
          <h2>Moderation Queue{flaggedCount > 0 ? ` (${flaggedCount})` : ""}</h2>
          <ModerationQueue onCountChange={setFlaggedCount} />
        </section>

        <section className={styles.quickActions}>
          <h2>Agent Gateway</h2>
          <AgentManager />
        </section>
      </div>
    </>
  );
};
export default AdminDashboard;

import React from "react";
import { Link } from "react-router-dom";
import styles from "./Footer.module.css";
import AppStoreBadge from "../AppStoreBadge/AppStoreBadge";

const Footer = () => {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>

        {/* Brand */}
        <div className={styles.brand}>
          <Link to="/" className={styles.logo}>StanBox</Link>
          <p className={styles.tagline}>The culture's ranking system.</p>
          <AppStoreBadge className={styles.appBadge} />
        </div>

        {/* Nav links */}
        <nav className={styles.nav}>
          <div className={styles.navCol}>
            <span className={styles.navLabel}>Platform</span>
            <Link to="/" className={styles.navLink}>Home</Link>
            <Link to="/events" className={styles.navLink}>Events</Link>
            <Link to="/rooms" className={styles.navLink}>Rooms</Link>
          </div>
          <div className={styles.navCol}>
            <span className={styles.navLabel}>Account</span>
            <Link to="/signup" className={styles.navLink}>Join StanBox</Link>
            <Link to="/login" className={styles.navLink}>Sign in</Link>
          </div>
        </nav>

      </div>

      <div className={styles.bottom}>
        <span>© {year} StanBox. All rights reserved.</span>
        <Link to="/terms" className={styles.termsLink}>Terms of Use</Link>
        <Link to="/privacy" className={styles.termsLink}>Privacy Policy</Link>
        <Link to="/support" className={styles.termsLink}>Support</Link>
      </div>

      {/* Required credit: MusicBrainz genre tags are CC BY-NC-SA, which
          requires attribution, and MetaBrainz asks to be credited for
          ListenBrainz data. See Terms §7. */}
      <p className={styles.credits}>
        Music data from{" "}
        <a href="https://musicbrainz.org" target="_blank" rel="noopener noreferrer" className={styles.termsLink}>MusicBrainz</a>
        {" "}and{" "}
        <a href="https://listenbrainz.org" target="_blank" rel="noopener noreferrer" className={styles.termsLink}>ListenBrainz</a>
        , projects of the{" "}
        <a href="https://metabrainz.org" target="_blank" rel="noopener noreferrer" className={styles.termsLink}>MetaBrainz Foundation</a>.
      </p>
    </footer>
  );
};

export default Footer;

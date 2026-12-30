import React from "react";
import { Link } from "react-router-dom";
import { resolveImageUrl } from "../../utils/imageUrl";
import UpvoteButton from "./UpvoteButton";
import styles from "./Lyrics.module.css";

// One annotation: the quoted line, the note, and where it's from. Used in
// the feed (inside FeedPost, which draws the header) and on the #bars page.
// `showSong` adds the cover + song link, which the lyrics page doesn't need.
export default function LyricAnnotationCard({ annotation, currentUserId, showSong = true, onVote }) {
  const a = annotation;
  const canVote = !!currentUserId && currentUserId !== a.user_id;
  return (
    <div className={styles.card}>
      <div className={styles.tagRow}>
        <Link to="/bars" className={styles.tag}>
          #bars
        </Link>
        {a.bar_of_week ? (
          <Link to={`/bars/prompts/${a.prompt_id}`} className={styles.winnerChip}>
            🏆 Bar of the week
          </Link>
        ) : (
          a.prompt_id && (
            <Link to={`/bars/prompts/${a.prompt_id}`} className={styles.entryChip}>
              Bar of the week entry
            </Link>
          )
        )}
      </div>
      <blockquote className={styles.quote}>“{a.line_text}”</blockquote>
      <div className={styles.noteRow}>
        {a.is_artist && <span className={styles.artistChip}>✓ Artist&rsquo;s note</span>}
        <p className={styles.note}>{a.body}</p>
      </div>
      <div className={styles.cardFoot}>
        {showSong && a.track_id && (
          <Link to={`/lyrics/${a.track_id}`} className={styles.songLink}>
            <img
              src={resolveImageUrl(a.album_image_url, "https://via.placeholder.com/40?text=♪")}
              alt=""
              className={styles.songThumb}
              loading="lazy"
            />
            <span className={styles.songMeta}>
              <span className={styles.songTitle}>{a.track_title}</span>
              <span className={styles.songArtist}>{a.artist_name}</span>
            </span>
          </Link>
        )}
        <UpvoteButton annotation={a} canVote={canVote} onChange={onVote} />
      </div>
    </div>
  );
}

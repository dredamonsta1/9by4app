import React, { useRef, useState } from "react";
import { toast } from "react-toastify";
import { resolveImageUrl } from "../../utils/imageUrl";
import { COVER_ACCEPT, setAlbumCoverLink, uploadAlbumCover } from "../../utils/albumCover";
import styles from "./AlbumCoverEditor.module.css";

// One album's cover in YourMusic: the image, plus upload / link / remove.
// The upload goes straight to Cloudinary (utils/albumCover.js); the server
// checks the file before it's saved. `onChanged` gets the album's new cover
// fields so the list can update without a reload.
const AlbumCoverEditor = ({ album, onChanged }) => {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(null); // "upload" | "link" | "remove" | null
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState("");
  const hasCover = !!album.album_image_url;

  const run = async (kind, work, success) => {
    setBusy(kind);
    try {
      const fields = await work();
      onChanged?.(fields);
      toast.success(success);
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again should still fire
    if (!file) return;
    await run("upload", () => uploadAlbumCover(album.album_id, file), "Cover updated.");
  };

  const saveLink = async (e) => {
    e.preventDefault();
    const url = link.trim();
    if (!/^https:\/\//i.test(url)) {
      toast.error("Use an https:// link to an image.");
      return;
    }
    const ok = await run("link", () => setAlbumCoverLink(album.album_id, url), "Cover updated.");
    if (ok) {
      setLinkOpen(false);
      setLink("");
    }
  };

  const remove = () => run("remove", () => setAlbumCoverLink(album.album_id, null), "Cover removed.");

  return (
    <div className={styles.editor}>
      <img
        src={resolveImageUrl(album.album_image_url, "https://via.placeholder.com/64?text=♪")}
        alt={hasCover ? `${album.album_name} cover` : `${album.album_name} has no cover`}
        className={styles.cover}
      />
      <div className={styles.actions}>
        <input
          ref={inputRef}
          type="file"
          accept={COVER_ACCEPT}
          className={styles.hiddenInput}
          onChange={onFile}
          aria-label={`Cover image for ${album.album_name}`}
          disabled={!!busy}
        />
        <button
          type="button"
          className={styles.action}
          onClick={() => inputRef.current?.click()}
          disabled={!!busy}
        >
          {busy === "upload" ? "Uploading…" : hasCover ? "Change cover" : "Upload cover"}
        </button>
        <button
          type="button"
          className={styles.linkAction}
          onClick={() => setLinkOpen((o) => !o)}
          disabled={!!busy}
          aria-expanded={linkOpen}
        >
          Use a link
        </button>
        {hasCover && (
          <button type="button" className={styles.linkAction} onClick={remove} disabled={!!busy}>
            {busy === "remove" ? "Removing…" : "Remove"}
          </button>
        )}
      </div>
      {linkOpen && (
        <form className={styles.linkForm} onSubmit={saveLink}>
          <input
            type="url"
            className={styles.linkInput}
            placeholder="https://…"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            aria-label={`Cover image link for ${album.album_name}`}
            disabled={!!busy}
          />
          <button type="submit" className={styles.action} disabled={!!busy || !link.trim()}>
            {busy === "link" ? "Saving…" : "Save link"}
          </button>
        </form>
      )}
      <span className={styles.hint}>JPG, PNG or WebP · at least 500×500 · up to 10 MB</span>
    </div>
  );
};

export default AlbumCoverEditor;

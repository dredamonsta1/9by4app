import React, { useCallback, useEffect, useRef, useState } from "react";
import DropStatus from "./DropStatus";
import { toast } from "react-toastify";
import axiosInstance from "../../utils/axiosInstance";
import {
  loadCloudinaryWidgetScript,
  STANBOX_WIDGET_PALETTE,
} from "../../utils/cloudinaryUploadWidget";
import TrackList from "./TrackList";
import AlbumCoverEditor from "./AlbumCoverEditor";
import { COVER_ACCEPT, coverFileProblem, uploadAlbumCover } from "../../utils/albumCover";
import styles from "./YourMusic.module.css";
import { RELEASE_TYPE_LABEL } from "../../utils/releaseType";

// Pillar B self-serve: artists set price + upload audio for their own albums
// without the admin in the loop. Renders inside ArtistSettings for verified
// artists; replaces the admin-paste-public_id flow on the artist side.

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const dollarsToCents = (str) => {
  const n = parseFloat(str);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
};

const centsToDollars = (cents) =>
  cents == null ? "" : (cents / 100).toFixed(2);

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_MIN = 1900;
const YEAR_MAX = 2030;

// Type-driven price floors mirror the backend. Keep in sync with
// PRICE_FLOORS_CENTS in nineByFourApi src/routes/artists.js.
const PRICE_FLOORS_CENTS = {
  single: 99,
  ep: 499,
  album: 999,
};
const floorFor = (type) => PRICE_FLOORS_CENTS[type] ?? PRICE_FLOORS_CENTS.album;

const YourMusic = () => {
  const [albums, setAlbums] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Per-album working form state keyed by album_id: { price_dollars,
  // download_enabled, audio_cloudinary_public_id, audio_format, dirty }
  const [forms, setForms] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [uploadingId, setUploadingId] = useState(null);
  const widgetRef = useRef(null);
  // Album IDs whose track editor is currently expanded.
  const [expandedTracksAlbumIds, setExpandedTracksAlbumIds] = useState(() => new Set());

  const toggleTracks = useCallback((albumId) => {
    setExpandedTracksAlbumIds((prev) => {
      const next = new Set(prev);
      if (next.has(albumId)) {
        next.delete(albumId);
      } else {
        next.add(albumId);
      }
      return next;
    });
  }, []);

  // Create-new-release form state.
  const [createOpen, setCreateOpen] = useState(false);
  // A cover picked in the create form. Uploaded once the album exists,
  // since the upload is signed for a specific album.
  const [createCover, setCreateCover] = useState(null);
  const createCoverRef = useRef(null);
  const [createForm, setCreateForm] = useState({
    album_name: "",
    year: String(CURRENT_YEAR),
    release_date: "",
    album_image_url: "",
    release_type: "album",
    announce: true,
    drop_at: "",
  });
  const [creating, setCreating] = useState(false);

  // Preload the Cloudinary widget script in the background once the component
  // mounts. Fire-and-forget — the upload click waits for it explicitly too.
  useEffect(() => {
    loadCloudinaryWidgetScript().catch(() => {});
  }, []);

  const seedFormsFromAlbums = useCallback((rows) => {
    const next = {};
    for (const a of rows) {
      next[a.album_id] = {
        price_dollars: centsToDollars(a.price_cents),
        download_enabled: !!a.download_enabled,
        audio_cloudinary_public_id: a.audio_cloudinary_public_id ?? "",
        audio_format: a.audio_format ?? "mp3",
        dirty: false,
      };
    }
    setForms(next);
  }, []);

  const fetchAlbums = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await axiosInstance.get("/artists/me/albums");
      const rows = res.data?.albums ?? [];
      setAlbums(rows);
      seedFormsFromAlbums(rows);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load your albums.");
    } finally {
      setLoading(false);
    }
  }, [seedFormsFromAlbums]);

  useEffect(() => {
    fetchAlbums();
  }, [fetchAlbums]);

  // Re-reads only the announcement fields (Story 49), so unsaved price or
  // audio edits in other rows survive. Saving audio can be what makes an
  // album's post go live.
  const refreshDropState = useCallback(async () => {
    try {
      const res = await axiosInstance.get("/artists/me/albums");
      const byId = new Map((res.data?.albums ?? []).map((a) => [a.album_id, a]));
      setAlbums((prev) =>
        prev.map((a) => {
          const fresh = byId.get(a.album_id);
          if (!fresh) return a;
          const { announce, drop_at, listenable_at, dropped, dropped_at } = fresh;
          return { ...a, announce, drop_at, listenable_at, dropped, dropped_at };
        })
      );
    } catch {
      // Leave the last known state; the next page load corrects it.
    }
  }, []);

  const updateForm = (albumId, patch) => {
    setForms((prev) => ({
      ...prev,
      [albumId]: { ...prev[albumId], ...patch, dirty: true },
    }));
  };

  const openCloudinaryWidget = async (album) => {
    setUploadingId(album.album_id);
    try {
      await loadCloudinaryWidgetScript();
      const sigRes = await axiosInstance.post(
        "/artists/me/cloudinary/audio-signature",
        { album_id: album.album_id }
      );
      const sig = sigRes.data;

      // Close any previously opened widget before re-creating.
      if (widgetRef.current) {
        try { widgetRef.current.destroy(); } catch { /* widget may already be torn down */ }
        widgetRef.current = null;
      }

      const widget = window.cloudinary.createUploadWidget(
        {
          cloudName: sig.cloud_name,
          apiKey: sig.api_key,
          uploadSignature: sig.signature,
          uploadSignatureTimestamp: sig.timestamp,
          uploadPreset: sig.upload_preset, // server-defined preset enforces
                                           // type=authenticated + resource_type=video
                                           // on Cloudinary's side — can't be
                                           // tampered with by the client
          folder: sig.folder,
          sources: ["local"],
          multiple: false,
          maxFileSize: MAX_FILE_SIZE_BYTES,
          clientAllowedFormats: ["mp3", "wav", "flac"],
          showSkipCropButton: false,
          showUploadMoreButton: false,
          styles: { palette: STANBOX_WIDGET_PALETTE },
        },
        (err, result) => {
          if (err) {
            // Cloudinary surfaces validation failures (signature, format, size)
            // via this callback before opening the file picker, so the widget
            // does the user-facing error UX for us. Reset our spinner only.
            setUploadingId(null);
            if (result?.statusText !== "User closed widget") {
              console.error("Cloudinary upload error:", err, result);
              toast.error("Upload failed. Please try again.");
            }
            return;
          }
          if (result?.event === "success") {
            const info = result.info;
            // info.format is something like 'mp3' / 'wav' / 'flac'.
            updateForm(album.album_id, {
              audio_cloudinary_public_id: info.public_id,
              audio_format: (info.format || "mp3").toLowerCase(),
            });
            toast.success(`"${album.album_name}" audio uploaded. Save to publish.`);
            setUploadingId(null);
          }
          if (result?.event === "abort" || result?.event === "close") {
            setUploadingId(null);
          }
        }
      );
      widgetRef.current = widget;
      widget.open();
    } catch (err) {
      console.error("openCloudinaryWidget error:", err);
      toast.error(
        err.response?.data?.message || "Failed to start upload."
      );
      setUploadingId(null);
    }
  };

  const handleSave = async (album) => {
    const form = forms[album.album_id];
    if (!form) return;

    // Client-side price validation. Server enforces the same; this is just
    // for a faster error surface. Floor depends on the album's release_type.
    const priceCents =
      form.price_dollars === "" ? null : dollarsToCents(form.price_dollars);
    const floor = floorFor(album.release_type);
    if (priceCents != null && (!Number.isInteger(priceCents) || priceCents < floor)) {
      toast.error(`Price must be at least $${(floor / 100).toFixed(2)} or blank.`);
      return;
    }

    const payload = {
      price_cents: priceCents,
      download_enabled: form.download_enabled,
      audio_cloudinary_public_id: form.audio_cloudinary_public_id?.trim() || null,
      audio_format: form.audio_format || "mp3",
    };

    setSavingId(album.album_id);
    try {
      const res = await axiosInstance.patch(
        `/artists/me/albums/${album.album_id}/commerce`,
        payload
      );
      const updated = res.data?.album;
      setAlbums((prev) =>
        prev.map((a) => (a.album_id === updated.album_id ? { ...a, ...updated } : a))
      );
      setForms((prev) => ({
        ...prev,
        [album.album_id]: {
          price_dollars: centsToDollars(updated.price_cents),
          download_enabled: !!updated.download_enabled,
          audio_cloudinary_public_id: updated.audio_cloudinary_public_id ?? "",
          audio_format: updated.audio_format ?? "mp3",
          dirty: false,
        },
      }));
      toast.success(`"${updated.album_name}" saved.`);
      refreshDropState();
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Failed to save."
      );
    } finally {
      setSavingId(null);
    }
  };

  const resetCreateForm = () => {
    setCreateForm({
      album_name: "",
      year: String(CURRENT_YEAR),
      release_date: "",
      album_image_url: "",
      release_type: "album",
      announce: true,
      drop_at: "",
    });
    setCreateCover(null);
    if (createCoverRef.current) createCoverRef.current.value = "";
  };

  // Merges new cover fields into one album in the list.
  const applyCover = useCallback((fields) => {
    if (!fields?.album_id) return;
    setAlbums((prev) =>
      prev.map((x) => (x.album_id === fields.album_id ? { ...x, ...fields } : x))
    );
  }, []);

  const handleCreate = async (e) => {
    e?.preventDefault?.();

    const name = createForm.album_name.trim();
    const yearInt = parseInt(createForm.year, 10);
    const imageRaw = createForm.album_image_url.trim();

    if (!name) {
      toast.error("Album name is required.");
      return;
    }
    if (!Number.isInteger(yearInt) || yearInt < YEAR_MIN || yearInt > YEAR_MAX) {
      toast.error(`Year must be between ${YEAR_MIN} and ${YEAR_MAX}.`);
      return;
    }
    // The server rejects a date whose year contradicts the year field. The
    // date input keeps them in sync automatically, so this only fires if
    // someone edits the year afterwards — catch it here rather than as a 400.
    if (
      createForm.release_date &&
      Number(createForm.release_date.slice(0, 4)) !== yearInt
    ) {
      toast.error("Release date must fall in the year you entered.");
      return;
    }
    if (imageRaw && !/^https?:\/\//i.test(imageRaw)) {
      toast.error("Album image URL must start with http(s)://, or leave it blank.");
      return;
    }
    // Checked before creating, so a bad file doesn't leave a coverless album.
    const coverProblem = createCover ? coverFileProblem(createCover) : null;
    if (coverProblem) {
      toast.error(coverProblem);
      return;
    }
    // datetime-local is the artist's local time; toISOString carries it to
    // the server unambiguously. A schedule only matters if it's announced.
    let dropAt = null;
    if (createForm.announce && createForm.drop_at) {
      const when = new Date(createForm.drop_at);
      if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        toast.error("The announcement time must be in the future.");
        return;
      }
      dropAt = when.toISOString();
    }

    setCreating(true);
    try {
      const res = await axiosInstance.post("/artists/me/albums", {
        album_name: name,
        year: yearInt,
        release_date: createForm.release_date || null,
        // An uploaded file wins over a pasted link.
        album_image_url: createCover ? null : imageRaw || null,
        release_type: createForm.release_type,
        announce: createForm.announce,
        drop_at: dropAt,
      });
      const created = res.data?.album;
      if (created) {
        setAlbums((prev) => [created, ...prev]);
        setForms((prev) => ({
          ...prev,
          [created.album_id]: {
            price_dollars: "",
            download_enabled: false,
            audio_cloudinary_public_id: "",
            audio_format: "mp3",
            dirty: false,
          },
        }));
      }
      // The album exists now; a failed cover upload mustn't hide that.
      if (created && createCover) {
        try {
          applyCover(await uploadAlbumCover(created.album_id, createCover));
        } catch (coverErr) {
          toast.error(
            `"${name}" was added, but the cover didn't upload: ${coverErr.message} Try again from the album below.`
          );
        }
      }
      resetCreateForm();
      setCreateOpen(false);
      toast.success(
        createForm.announce
          ? `"${name}" added. It'll be announced in the feed once you upload audio.`
          : `"${name}" added as a stealth drop. Upload audio + set a price to put it on sale.`
      );
    } catch (err) {
      toast.error(
        err.response?.data?.message ||
          err.response?.data?.error ||
          "Failed to create album."
      );
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <section className={styles.section}>
        <h2 className={styles.title}>Your music</h2>
        <p className={styles.muted}>Loading your albums…</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className={styles.section}>
        <h2 className={styles.title}>Your music</h2>
        <p className={styles.error}>{error}</p>
        <button type="button" className={styles.linkBtn} onClick={fetchAlbums}>
          Try again
        </button>
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>Your music</h2>
      <p className={styles.help}>
        Set a price, upload your audio, and flip <strong>Downloads enabled</strong>{" "}
        to put an album on sale. Fans see the Buy button on your artist page.
      </p>

      <div className={styles.createBlock}>
        {!createOpen ? (
          <button
            type="button"
            className={styles.createToggleBtn}
            onClick={() => setCreateOpen(true)}
          >
            + Add new release
          </button>
        ) : (
          <form className={styles.createForm} onSubmit={handleCreate}>
            <div className={styles.createGrid}>
              <label className={`${styles.field} ${styles.fieldWide}`}>
                <span className={styles.fieldLabel}>Release type *</span>
                <div className={styles.typeRow}>
                  {Object.entries(RELEASE_TYPE_LABEL).map(([value, label]) => (
                    <label
                      key={value}
                      className={`${styles.typeOption} ${
                        createForm.release_type === value ? styles.typeOptionActive : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="release_type"
                        value={value}
                        checked={createForm.release_type === value}
                        onChange={() =>
                          setCreateForm((f) => ({ ...f, release_type: value }))
                        }
                        disabled={creating}
                      />
                      <span>{label}</span>
                      <span className={styles.typeFloor}>
                        ${(PRICE_FLOORS_CENTS[value] / 100).toFixed(2)}+
                      </span>
                    </label>
                  ))}
                </div>
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>
                  {RELEASE_TYPE_LABEL[createForm.release_type]} name *
                </span>
                <input
                  type="text"
                  className={styles.input}
                  placeholder="My New Drop"
                  value={createForm.album_name}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, album_name: e.target.value }))
                  }
                  autoFocus
                  maxLength={255}
                  disabled={creating}
                />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Year *</span>
                <input
                  type="number"
                  inputMode="numeric"
                  className={styles.input}
                  placeholder={String(CURRENT_YEAR)}
                  min={YEAR_MIN}
                  max={YEAR_MAX}
                  value={createForm.year}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, year: e.target.value }))
                  }
                  disabled={creating}
                />
              </label>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Release date</span>
                <input
                  type="date"
                  className={styles.input}
                  min={`${YEAR_MIN}-01-01`}
                  max={`${YEAR_MAX}-12-31`}
                  value={createForm.release_date}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      release_date: e.target.value,
                      // Year follows the date so the two can't disagree. Left
                      // editable on its own for back-catalogue releases where
                      // the exact day is genuinely unknown.
                      year: e.target.value ? e.target.value.slice(0, 4) : f.year,
                    }))
                  }
                  disabled={creating}
                />
                <span className={styles.fieldHint}>
                  Needed to appear in quarterly picks and new-release lists.
                </span>
              </label>
              <label className={`${styles.field} ${styles.fieldWide}`}>
                <span className={styles.fieldLabel}>Cover image (optional)</span>
                <input
                  ref={createCoverRef}
                  type="file"
                  accept={COVER_ACCEPT}
                  className={styles.fileInput}
                  onChange={(e) => setCreateCover(e.target.files?.[0] ?? null)}
                  disabled={creating}
                />
                <span className={styles.fieldHint}>
                  JPG, PNG or WebP · at least 500×500 · up to 10 MB
                </span>
              </label>
              <label className={`${styles.field} ${styles.fieldWide}`}>
                <span className={styles.fieldLabel}>Or a cover image link</span>
                <input
                  type="url"
                  className={styles.input}
                  placeholder="https://…"
                  value={createForm.album_image_url}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, album_image_url: e.target.value }))
                  }
                  disabled={creating || !!createCover}
                />
              </label>
              <div className={`${styles.field} ${styles.fieldWide}`}>
                <label className={styles.toggleRow}>
                  <input
                    type="checkbox"
                    checked={createForm.announce}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, announce: e.target.checked }))
                    }
                    disabled={creating}
                  />
                  <span>Announce in the feed</span>
                </label>
                <span className={styles.fieldHint}>
                  {createForm.announce
                    ? "Everyone on StanBox sees a post when it's ready to play, and fans with you in their Top 20 get it pinned at the top."
                    : "Stealth drop: it goes on your page with no announcement. You can announce it later."}
                </span>
              </div>
              {createForm.announce && (
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Announce at (optional)</span>
                  <input
                    type="datetime-local"
                    className={styles.input}
                    value={createForm.drop_at}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, drop_at: e.target.value }))
                    }
                    disabled={creating}
                  />
                  <span className={styles.fieldHint}>
                    Your local time. Leave blank to announce as soon as audio is uploaded.
                  </span>
                </label>
              )}
            </div>
            <div className={styles.createActions}>
              <button
                type="submit"
                className={styles.saveBtn}
                disabled={creating}
              >
                {creating
                  ? "Creating…"
                  : `Create ${RELEASE_TYPE_LABEL[createForm.release_type].toLowerCase()}`}
              </button>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => {
                  resetCreateForm();
                  setCreateOpen(false);
                }}
                disabled={creating}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {albums.length === 0 ? (
        <p className={styles.muted}>No albums in your catalog yet.</p>
      ) : (
        <ul className={styles.list}>
          {albums.map((a) => {
            const form = forms[a.album_id] ?? {};
            const isUploading = uploadingId === a.album_id;
            const isSaving = savingId === a.album_id;
            const hasAudio = !!form.audio_cloudinary_public_id;
            const onSale = !!(a.price_cents && a.download_enabled && a.audio_cloudinary_public_id);

            return (
              <li key={a.album_id} className={styles.row}>
                <AlbumCoverEditor album={a} onChanged={applyCover} />
                <div className={styles.rowMain}>
                  <div className={styles.rowHeader}>
                    <span className={styles.albumName}>{a.album_name}</span>
                    <span className={styles.year}>{a.year ?? "—"}</span>
                    {a.release_type && a.release_type !== "album" && (
                      <span className={styles.badgeType}>
                        {RELEASE_TYPE_LABEL[a.release_type] ?? a.release_type}
                      </span>
                    )}
                    {onSale && <span className={styles.badgeOnSale}>On sale</span>}
                    {!onSale && hasAudio && (
                      <span className={styles.badgeDraft}>Audio uploaded</span>
                    )}
                  </div>

                  <DropStatus album={a} onChanged={refreshDropState} />

                  <div className={styles.rowControls}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Price (USD)</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        className={styles.input}
                        placeholder="9.99"
                        value={form.price_dollars ?? ""}
                        onChange={(e) =>
                          updateForm(a.album_id, { price_dollars: e.target.value })
                        }
                      />
                    </label>

                    <button
                      type="button"
                      className={styles.uploadBtn}
                      onClick={() => openCloudinaryWidget(a)}
                      disabled={isUploading}
                    >
                      {isUploading
                        ? "Opening…"
                        : hasAudio
                        ? "Replace audio"
                        : "Upload audio"}
                    </button>

                    <label className={styles.toggleRow}>
                      <input
                        type="checkbox"
                        checked={!!form.download_enabled}
                        onChange={(e) =>
                          updateForm(a.album_id, { download_enabled: e.target.checked })
                        }
                      />
                      <span>Downloads enabled</span>
                    </label>

                    <button
                      type="button"
                      className={styles.saveBtn}
                      onClick={() => handleSave(a)}
                      disabled={isSaving || !form.dirty}
                    >
                      {isSaving ? "Saving…" : form.dirty ? "Save" : "Saved"}
                    </button>
                  </div>

                  {hasAudio && (
                    <span className={styles.audioSummary}>
                      Audio: {form.audio_format?.toUpperCase()} ·{" "}
                      <code>{form.audio_cloudinary_public_id}</code>
                    </span>
                  )}

                  <button
                    type="button"
                    className={styles.tracksToggleBtn}
                    onClick={() => toggleTracks(a.album_id)}
                  >
                    {expandedTracksAlbumIds.has(a.album_id)
                      ? "Hide tracks ▾"
                      : "Manage tracks ▸"}
                  </button>

                  {expandedTracksAlbumIds.has(a.album_id) && (
                    <TrackList album={a} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default YourMusic;

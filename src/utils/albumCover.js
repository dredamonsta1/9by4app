// Album covers for verified artists (nineByFourApi artists.js cover routes).
//
// Upload flow:
//   1. POST /artists/me/cloudinary/cover-signature { album_id }
//   2. POST the file + signed params straight to Cloudinary
//   3. PATCH /artists/me/albums/:id/cover { public_id }
// The server checks the file on Cloudinary in step 3 (format, size, at least
// 500×500) and removes it if it doesn't qualify, so the checks here are only
// there to fail fast before uploading.

import axiosInstance from "./axiosInstance";

export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const COVER_ACCEPT = COVER_TYPES.join(",");
export const COVER_MAX_BYTES = 10 * 1024 * 1024;

/** Why this file can't be a cover, or null if it can be tried. */
export function coverFileProblem(file) {
  if (!file) return "Choose an image.";
  if (!COVER_TYPES.includes(file.type)) return "The cover must be a JPG, PNG or WebP image.";
  if (file.size > COVER_MAX_BYTES) return "The cover must be 10 MB or smaller.";
  return null;
}

/** The server's message from an axios error, or a fallback. */
export const serverMessage = (err, fallback) =>
  err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback;

/**
 * Uploads `file` as the cover of `albumId`. Resolves to the album's new cover
 * fields ({ album_id, album_image_url, album_image_public_id }); rejects with
 * an Error whose message can be shown as is.
 */
export async function uploadAlbumCover(albumId, file) {
  const problem = coverFileProblem(file);
  if (problem) throw new Error(problem);

  let signed;
  try {
    ({ data: signed } = await axiosInstance.post("/artists/me/cloudinary/cover-signature", {
      album_id: albumId,
    }));
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't start the upload."));
  }

  // Straight to Cloudinary with fetch, not axiosInstance: that would attach
  // the StanBox login token to a request for another site.
  const form = new FormData();
  form.append("file", file);
  for (const key of ["api_key", "timestamp", "signature", "folder", "public_id", "allowed_formats"]) {
    form.append(key, String(signed[key]));
  }
  let res;
  try {
    res = await fetch(signed.upload_url, { method: "POST", body: form });
  } catch {
    throw new Error("The upload didn't go through. Check your connection and try again.");
  }
  const uploaded = await res.json().catch(() => ({}));
  if (!res.ok || !uploaded?.public_id) {
    throw new Error(
      uploaded?.error?.message
        ? `The image was refused: ${uploaded.error.message}`
        : `The upload didn't go through (${res.status}). Try again.`
    );
  }

  try {
    const { data } = await axiosInstance.patch(`/artists/me/albums/${albumId}/cover`, {
      public_id: uploaded.public_id,
    });
    return data;
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't save the cover."));
  }
}

/** Sets the cover to a link, or removes it with null. */
export async function setAlbumCoverLink(albumId, url) {
  try {
    const { data } = await axiosInstance.patch(`/artists/me/albums/${albumId}/cover`, {
      album_image_url: url,
    });
    return data;
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't save the cover."));
  }
}

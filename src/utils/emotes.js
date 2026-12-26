// Story 62b: artists' custom emotes (nineByFourApi artists.js emote routes).
//
// Upload: sign → the browser POSTs straight to Cloudinary → POST
// /artists/me/emotes { code, public_id }. The server checks the file
// (PNG/WebP/GIF, ≤1 MB, 64–1024 px, roughly square) and deletes it if it
// doesn't qualify; the checks here only fail fast.
//
// In rooms: emotes are typed as :code: in chat and sent as reactions
// { emote: code }. Only people whose room token says "emotes": true (the host
// and fans with the host in their Top 20) can send them, and apps only show
// emotes from those senders.

import axiosInstance from "./axiosInstance";
import { serverMessage } from "./albumCover";

export const EMOTE_TYPES = ["image/png", "image/webp", "image/gif"];
export const EMOTE_ACCEPT = EMOTE_TYPES.join(",");
export const EMOTE_MAX_BYTES = 1024 * 1024;
export const MAX_EMOTES = 10;

const CODE = /^[a-z0-9_]{2,20}$/;

/** ":Fire:" → "fire", or null if it can't be a code. */
export function normaliseCode(raw) {
  const code = String(raw ?? "").trim().replace(/^:+|:+$/g, "").toLowerCase();
  return CODE.test(code) ? code : null;
}

export function emoteFileProblem(file) {
  if (!file) return "Choose an image.";
  if (!EMOTE_TYPES.includes(file.type)) return "Emotes must be PNG, WebP or GIF images.";
  if (file.size > EMOTE_MAX_BYTES) return "Emotes must be 1 MB or smaller.";
  return null;
}

export async function fetchEmotes(artistId) {
  if (!artistId) return [];
  const { data } = await axiosInstance.get(`/artists/${artistId}/emotes`);
  return Array.isArray(data?.emotes) ? data.emotes : [];
}

/** Uploads `file` as emote `code`. Rejects with a message that can be shown. */
export async function uploadEmote(code, file) {
  const clean = normaliseCode(code);
  if (!clean) throw new Error("The code must be 2-20 letters, numbers or underscores.");
  const problem = emoteFileProblem(file);
  if (problem) throw new Error(problem);

  let signed;
  try {
    ({ data: signed } = await axiosInstance.post("/artists/me/cloudinary/emote-signature"));
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't start the upload."));
  }
  // Straight to Cloudinary with fetch, so the StanBox token isn't sent there.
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
    throw new Error(uploaded?.error?.message ? `The image was refused: ${uploaded.error.message}` : "The upload didn't go through. Try again.");
  }
  try {
    const { data } = await axiosInstance.post("/artists/me/emotes", { code: clean, public_id: uploaded.public_id });
    return data;
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't save the emote."));
  }
}

export async function deleteEmote(emoteId) {
  try {
    await axiosInstance.delete(`/artists/me/emotes/${emoteId}`);
  } catch (err) {
    throw new Error(serverMessage(err, "Couldn't remove the emote."));
  }
}

/**
 * Splits chat text into text and emote parts: "so :fire: rn" →
 * ["so ", { emote }, " rn"]. Only codes in `byCode` become emotes.
 */
export function splitEmotes(text, byCode) {
  if (!text || !byCode || byCode.size === 0) return [text];
  const parts = [];
  let last = 0;
  for (const m of text.matchAll(/:([a-z0-9_]{2,20}):/gi)) {
    const emote = byCode.get(m[1].toLowerCase());
    if (!emote) continue;
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push({ emote });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts.length ? parts : [text];
}

// Story 48 round 2: an invite link (onstanbox.com/i/CODE) is remembered
// until signup, so the code reaches the signup call and the join page can
// say who invited you. An artist's link also suggests that artist as the
// first pick on /welcome (suggested, never added for you).

const INVITE_KEY = "stanbox_invite";
const SUGGEST_KEY = "stanbox_suggested_artist";

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};

/** { code, inviter_username, artist_id, artist_name, artist_image_url } */
export const readInvite = () => read(INVITE_KEY);
export const saveInvite = (invite) => localStorage.setItem(INVITE_KEY, JSON.stringify(invite));
export const clearInvite = () => localStorage.removeItem(INVITE_KEY);

/** { artist_id, artist_name, image_url } */
export const readSuggestedArtist = () => read(SUGGEST_KEY);
export const saveSuggestedArtist = (artist) => localStorage.setItem(SUGGEST_KEY, JSON.stringify(artist));
export const clearSuggestedArtist = () => localStorage.removeItem(SUGGEST_KEY);

// New releases from the catalog as posts in the feed (Story 49).
//
// GET /albums/new-releases returns artists' own StanBox drops first, then
// catalog albums and EPs ranked by clout. Drops already arrive as full
// "album" posts in the feed, so only the catalog ones are added here, as
// post_type "release", capped so they don't bury fans' posts.
//
// Each goes in by its release date. The feed's own order is kept as the
// server sent it: a fan's pinned drops stay on top, and nothing is re-sorted.

export const MAX_FEED_RELEASES = 15;

// release_date is a calendar day. Noon local keeps it on the right day in
// every US time zone when it's compared with post timestamps.
const releaseTime = (r) => {
  const day = typeof r.release_date === "string" ? r.release_date.slice(0, 10) : null;
  const t = day ? new Date(`${day}T12:00:00`).getTime() : NaN;
  return Number.isNaN(t) ? null : t;
};

export function mergeReleasesIntoFeed(feed, releases, { max = MAX_FEED_RELEASES } = {}) {
  if (!Array.isArray(releases) || releases.length === 0) return feed;

  const inFeed = new Set(
    feed.filter((p) => p.post_type === "album").map((p) => p.album_id)
  );
  const toAdd = releases
    .filter((r) => !r.on_stanbox && !inFeed.has(r.album_id) && releaseTime(r) != null)
    .slice(0, max)
    .map((r) => ({
      ...r,
      post_type: "release",
      created_at: new Date(releaseTime(r)).toISOString(),
    }))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (toAdd.length === 0) return feed;

  // Pinned fan drops lead the feed; releases go below them.
  let pinned = 0;
  while (pinned < feed.length && feed[pinned].post_type === "album" && feed[pinned].is_fan_drop) {
    pinned++;
  }
  const out = feed.slice(0, pinned);
  let i = pinned;
  for (const release of toAdd) {
    const t = Date.parse(release.created_at);
    while (i < feed.length && Date.parse(feed[i].created_at) >= t) out.push(feed[i++]);
    out.push(release);
  }
  while (i < feed.length) out.push(feed[i++]);
  return out;
}

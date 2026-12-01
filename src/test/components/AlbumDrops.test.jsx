import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../utils";

// Story 49: album drops. Artists' albums are announced in the feed when
// they're listenable (or at a time the artist picks) unless it's a stealth
// drop, and the landing page has a New releases row.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
vi.mock("../../utils/cloudinaryUploadWidget", () => ({
  loadCloudinaryWidgetScript: vi.fn().mockResolvedValue(undefined),
  STANBOX_WIDGET_PALETTE: {},
}));
vi.mock("react-toastify", () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";
import { toast } from "react-toastify";
import AlbumDropPost from "../../components/Feed/AlbumDropPost";
import ReleasePost from "../../components/Feed/ReleasePost";
import { mergeReleasesIntoFeed, MAX_FEED_RELEASES } from "../../utils/mergeReleasesIntoFeed";
import YourMusic from "../../components/YourMusic/YourMusic";
import ArtistPanel from "../../components/ArtistPanel/ArtistPanel";
import { dropState } from "../../components/YourMusic/DropStatus";

const drop = {
  id: 7,
  post_type: "album",
  user_id: 50,
  album_id: 7,
  album_name: "Midnight Garden",
  album_image_url: "https://img.test/cover.jpg",
  release_type: "ep",
  artist_id: 130427,
  artist_name: "Aver Ray",
  created_at: new Date().toISOString(),
  is_fan_drop: false,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AlbumDropPost", () => {
  const renderPost = (post) =>
    renderWithProviders(
      <ul>
        <AlbumDropPost post={post} />
      </ul>
    );

  it("says who dropped what, and links to the artist page", () => {
    renderPost(drop);
    expect(screen.getByText(/dropped a new EP/)).toBeInTheDocument();
    expect(screen.getByText("Midnight Garden")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View EP" })).toHaveAttribute("href", "/artist/130427");
  });

  it("offers a preview without needing an account", () => {
    renderPost(drop);
    expect(screen.getByRole("button", { name: "Preview Midnight Garden" })).toBeInTheDocument();
  });

  it("marks a fan's drop", () => {
    renderPost({ ...drop, is_fan_drop: true });
    expect(screen.getByText("In your Top 20")).toBeInTheDocument();
  });

  it("shows no fan mark to everyone else", () => {
    renderPost(drop);
    expect(screen.queryByText("In your Top 20")).not.toBeInTheDocument();
  });

  it("has no comment, delete or report controls, which don't support album posts", () => {
    renderPost(drop);
    expect(screen.queryByRole("button", { name: /comment|delete|report/i })).not.toBeInTheDocument();
  });
});

describe("the landing feed asks for album posts", () => {
  // Without include=album the API leaves them out (old iOS builds can't
  // decode them), so the web has to ask.
  const mj = { artist_id: 85, artist_name: "Michael Jackson", genre: "Pop", count: 6 };
  const respond = (feed) => (url) => {
    if (url === "/feed/public" || url === "/feed") return Promise.resolve({ data: feed });
    if (url === "/artists/85") return Promise.resolve({ data: { artist: mj } });
    if (url === "/profile/list") return Promise.resolve({ data: { list: [] } });
    if (url.startsWith("/artists?") || url === "/artists") {
      return Promise.resolve({ data: { artists: [mj], hasMore: false } });
    }
    return Promise.resolve({ data: [] });
  };
  const feedCall = (path) => axiosInstance.get.mock.calls.find(([url]) => url === path);

  it("for guests, and renders the drop card", async () => {
    axiosInstance.get.mockImplementation(respond([drop]));
    renderWithProviders(<ArtistPanel />, { preloadedState: { artists: { artists: [mj] } } });

    expect(await screen.findByText(/dropped a new EP/)).toBeInTheDocument();
    expect(feedCall("/feed/public")[1]).toEqual({ params: { include: "album" } });
  });

  it("for signed-in fans", async () => {
    axiosInstance.get.mockImplementation(respond([drop]));
    renderWithProviders(<ArtistPanel />, {
      preloadedState: {
        artists: { artists: [mj] },
        auth: { isLoggedIn: true, user: { id: 1, username: "andrew3" } },
      },
    });

    expect(await screen.findByText(/dropped a new EP/)).toBeInTheDocument();
    expect(feedCall("/feed")[1]).toEqual({ params: { include: "album" } });
    await waitFor(() =>
      expect(axiosInstance.get.mock.calls.map(([u]) => u)).toContain("/profile/list")
    );
  });
});

describe("catalog new releases in the feed", () => {
  const post = (id, iso, extra = {}) => ({ id, post_type: "text", created_at: iso, ...extra });
  const release = (album_id, day, extra = {}) => ({
    album_id, album_name: `Album ${album_id}`, artist_id: 3, artist_name: "Kanye West",
    release_date: day, release_type: "album", on_stanbox: false, ...extra,
  });
  const noon = (day) => new Date(`${day}T12:00:00`).toISOString();
  const ids = (feed) => feed.map((p) => (p.post_type === "release" ? `r${p.album_id}` : p.id));

  it("goes in by release date, without re-sorting the feed", () => {
    const feed = [post(1, noon("2026-11-30")), post(2, noon("2026-11-25"))];
    const out = mergeReleasesIntoFeed(feed, [release(10, "2026-11-27")]);
    expect(ids(out)).toEqual([1, "r10", 2]);
    expect(out[1].post_type).toBe("release");
  });

  it("keeps a fan's pinned drops on top", () => {
    const pinned = { ...drop, is_fan_drop: true, created_at: noon("2026-11-20") };
    const out = mergeReleasesIntoFeed([pinned, post(1, noon("2026-11-28"))], [release(10, "2026-11-29")]);
    expect(ids(out)).toEqual([7, "r10", 1]);
  });

  it("leaves out StanBox drops, which are already full posts", () => {
    const out = mergeReleasesIntoFeed([drop], [release(7, "2026-11-29", { on_stanbox: true }), release(8, "2026-11-29")]);
    expect(out.filter((p) => p.post_type === "release").map((p) => p.album_id)).toEqual([8]);
  });

  it(`adds at most ${MAX_FEED_RELEASES}, the most-stanned ones the API ranked first`, () => {
    const many = Array.from({ length: 40 }, (_, i) => release(100 + i, "2026-11-20"));
    const out = mergeReleasesIntoFeed([], many);
    expect(out).toHaveLength(MAX_FEED_RELEASES);
    expect(out[0].album_id).toBe(100);
  });

  it("returns the feed untouched when there are no releases", () => {
    const feed = [post(1, noon("2026-11-30"))];
    expect(mergeReleasesIntoFeed(feed, [])).toBe(feed);
  });

  it("renders compactly with a preview and a link to the artist", () => {
    renderWithProviders(
      <ul>
        <ReleasePost post={{ ...release(10, "2026-11-27"), post_type: "release" }} />
      </ul>
    );
    expect(screen.getByText(/New album/)).toBeInTheDocument();
    expect(screen.getByText("Album 10")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview Album 10" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View album" })).toHaveAttribute("href", "/artist/3");
  });

  it("show up in the landing feed for guests", async () => {
    const mj = { artist_id: 85, artist_name: "Michael Jackson", genre: "Pop", count: 6 };
    axiosInstance.get.mockImplementation((url) => {
      if (url === "/albums/new-releases") return Promise.resolve({ data: [release(10, "2026-11-27")] });
      if (url === "/artists/85") return Promise.resolve({ data: { artist: mj } });
      if (url.startsWith("/artists?") || url === "/artists") {
        return Promise.resolve({ data: { artists: [mj], hasMore: false } });
      }
      return Promise.resolve({ data: [] });
    });
    renderWithProviders(<ArtistPanel />, { preloadedState: { artists: { artists: [mj] } } });

    expect(await screen.findByLabelText("New album: Album 10 by Kanye West")).toBeInTheDocument();
    // The standalone landing row is gone.
    expect(screen.queryByRole("heading", { name: "New releases" })).not.toBeInTheDocument();
  });
});

describe("YourMusic — announcing a new release", () => {
  const openAndName = async (user) => {
    await user.click(await screen.findByRole("button", { name: /add new release/i }));
    await user.type(screen.getByLabelText(/album name/i), "Midnight Garden");
  };
  const posted = () => axiosInstance.post.mock.calls[0][1];

  beforeEach(() => {
    axiosInstance.get.mockResolvedValue({ data: { albums: [] } });
    axiosInstance.post.mockResolvedValue({ data: { album: null } });
  });

  it("announces by default, with no schedule", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    expect(screen.getByLabelText("Announce in the feed")).toBeChecked();
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalled());
    expect(posted()).toMatchObject({ announce: true, drop_at: null });
  });

  it("sends a stealth drop when the box is unticked", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    await user.click(screen.getByLabelText("Announce in the feed"));
    expect(screen.queryByLabelText(/announce at/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalled());
    expect(posted()).toMatchObject({ announce: false, drop_at: null });
  });

  it("sends a scheduled time as an unambiguous ISO timestamp", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    fireEvent.change(screen.getByLabelText(/announce at/i), { target: { value: "2030-01-15T09:30" } });
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalled());
    // The artist's local 9:30, carried as UTC so the server can't misread it.
    expect(posted().drop_at).toBe(new Date("2030-01-15T09:30").toISOString());
  });

  it("refuses a time in the past without calling the server", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    fireEvent.change(screen.getByLabelText(/announce at/i), { target: { value: "2020-01-15T09:30" } });
    await user.click(screen.getByRole("button", { name: /^create /i }));

    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/future/));
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });
});

describe("YourMusic — an album's announcement", () => {
  const album = (over) => ({
    album_id: 3,
    album_name: "Midnight Garden",
    year: 2026,
    release_type: "album",
    price_cents: null,
    download_enabled: false,
    audio_cloudinary_public_id: null,
    ...over,
  });
  const showing = (row) => axiosInstance.get.mockResolvedValue({ data: { albums: [album(row)] } });

  it("takes a live post down after confirming", async () => {
    showing({ announce: true, dropped: true, dropped_at: "2026-11-30T15:00:00Z", listenable_at: "2026-11-30T15:00:00Z" });
    axiosInstance.patch.mockResolvedValue({ data: { drop: {} } });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);

    await user.click(await screen.findByRole("button", { name: "Take down" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/artists/me/albums/3/drop", { announce: false });
  });

  it("announces a stealth drop on request", async () => {
    showing({ announce: false, listenable_at: "2026-11-30T15:00:00Z" });
    axiosInstance.patch.mockResolvedValue({ data: { drop: {} } });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);

    await user.click(await screen.findByRole("button", { name: "Announce now" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/artists/me/albums/3/drop", { announce: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Announced in the feed."));
  });

  it("tells the artist an album without audio is only queued", async () => {
    showing({ announce: null });
    axiosInstance.patch.mockResolvedValue({ data: { drop: {} } });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);

    await user.click(await screen.findByRole("button", { name: "Announce in the feed" }));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/as soon as audio/))
    );
  });

  it("shows the server's message when the change is refused", async () => {
    showing({ announce: false });
    axiosInstance.patch.mockRejectedValue({ response: { data: { message: "Album not found." } } });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);

    await user.click(await screen.findByRole("button", { name: "Announce now" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Album not found."));
  });
});

describe("dropState", () => {
  const NOW = Date.parse("2026-11-30T12:00:00Z");
  it("covers every state", () => {
    expect(dropState({ announce: null }, NOW)).toBe("never");
    expect(dropState({ announce: false }, NOW)).toBe("stealth");
    expect(dropState({ announce: true, dropped: true }, NOW)).toBe("live");
    expect(dropState({ announce: true, drop_at: "2026-12-05T00:00:00Z" }, NOW)).toBe("scheduled");
    expect(dropState({ announce: true, drop_at: null }, NOW)).toBe("waiting");
  });
});

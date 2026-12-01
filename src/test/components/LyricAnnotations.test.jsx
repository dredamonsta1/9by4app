import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, act } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { renderWithProviders, buildMockStore } from "../utils";

// Story 50: lyric annotations (#bars). Artists add lyrics to their own
// songs; fans annotate a line from the composer or the lyrics page, and each
// annotation is also a #bars post in the feed.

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
import { hasBarsTag, stripBarsTag, annotationFromFeedPost } from "../../utils/lyricsApi";
import { FeedPost } from "../../components/ArtistPanel/ArtistPanel";
import UploadModal from "../../components/UploadModal/UploadModal";
import LyricsPage from "../../pages/Lyrics/LyricsPage";
import TrackList from "../../components/YourMusic/TrackList";

const LINES = ["Woke up early on a Monday", "", "This the hook, say it twice", "Last line"];
const song = { track_id: 9, title: "First Song", artist_name: "E2E Lyricist", album_id: 3 };

const annotation = (extra = {}) => ({
  id: 1,
  track_id: 9,
  user_id: 8,
  username: "barsfan",
  line_index: 2,
  line_text: "This the hook, say it twice",
  body: "It's about repetition",
  is_artist: false,
  vote_count: 2,
  voted: false,
  created_at: new Date().toISOString(),
  ...extra,
});

const page = (extra = {}) => ({
  track_id: 9,
  title: "First Song",
  artist_id: 3,
  artist_name: "E2E Lyricist",
  album_name: "Notebook",
  lines: LINES,
  annotations: [],
  detached: [],
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("#bars tag", () => {
  it("finds the tag as its own word, any case", () => {
    expect(hasBarsTag("#bars this line")).toBe(true);
    expect(hasBarsTag("so good #BARS")).toBe(true);
    expect(hasBarsTag("#bars, wow")).toBe(true);
    expect(hasBarsTag("#barsoom")).toBe(false);
    expect(hasBarsTag("no tag")).toBe(false);
  });

  it("strips the tag from the note (the server adds it back)", () => {
    expect(stripBarsTag("#bars  this is about   time")).toBe("this is about time");
    expect(stripBarsTag("so good #bars")).toBe("so good");
  });
});

describe("annotation post in the feed", () => {
  const feedPost = {
    id: 77,
    post_type: "text",
    user_id: 8,
    username: "barsfan",
    content: "#bars “This the hook, say it twice” — It's about repetition",
    created_at: new Date().toISOString(),
    lyric_annotation_id: 1,
    lyric_track_id: 9,
    lyric_line_text: "This the hook, say it twice",
    lyric_body: "It's about repetition",
    lyric_track_title: "First Song",
    lyric_artist_name: "E2E Lyricist",
    lyric_artist_id: 3,
    lyric_is_artist: true,
    lyric_vote_count: 4,
    lyric_voted: false,
  };

  it("draws the card instead of the plain text", () => {
    renderWithProviders(<ul><FeedPost post={feedPost} currentUserId={5} onPlayMusic={() => {}} /></ul>);
    expect(screen.getByText("“This the hook, say it twice”")).toBeInTheDocument();
    expect(screen.getByText("It's about repetition")).toBeInTheDocument();
    expect(screen.queryByText(/^#bars “This the hook/)).not.toBeInTheDocument();
    expect(screen.getByText(/Artist’s note/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /First Song/ })).toHaveAttribute("href", "/lyrics/9");
    expect(screen.getByRole("link", { name: "#bars" })).toHaveAttribute("href", "/bars");
  });

  it("upvotes, and rolls back if the server refuses", async () => {
    axiosInstance.post.mockResolvedValueOnce({ data: { id: 1, voted: true, vote_count: 5 } });
    renderWithProviders(<ul><FeedPost post={feedPost} currentUserId={5} onPlayMusic={() => {}} /></ul>);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Upvote (4)" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/annotations/1/vote");
    expect(screen.getByRole("button", { name: "Remove upvote (5)" })).toBeInTheDocument();

    axiosInstance.delete.mockRejectedValueOnce(new Error("down"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove upvote (5)" })));
    expect(screen.getByRole("button", { name: "Remove upvote (5)" })).toBeInTheDocument();
  });

  it("won't let you upvote your own note, or vote as a guest", () => {
    const { unmount } = renderWithProviders(<ul><FeedPost post={feedPost} currentUserId={8} onPlayMusic={() => {}} /></ul>);
    expect(screen.getByRole("button", { name: "Upvote (4)" })).toBeDisabled();
    unmount();
    renderWithProviders(<ul><FeedPost post={feedPost} currentUserId={null} onPlayMusic={() => {}} /></ul>);
    expect(screen.getByRole("button", { name: "Upvote (4)" })).toBeDisabled();
  });

  it("maps feed fields to the annotation shape", () => {
    expect(annotationFromFeedPost(feedPost)).toMatchObject({ id: 1, track_id: 9, is_artist: true, vote_count: 4 });
  });
});

describe("composer: #bars", () => {
  const openText = () => {
    renderWithProviders(<UploadModal isOpen onClose={vi.fn()} onPostCreated={vi.fn()} />, {
      preloadedState: { auth: { user: { user_id: 5 }, isLoggedIn: true } },
    });
    fireEvent.click(screen.getByRole("button", { name: /text/i }));
  };

  beforeEach(() => {
    axiosInstance.get.mockImplementation((url) => {
      if (url === "/lyrics/songs") return Promise.resolve({ data: [song] });
      if (url === "/lyrics/tracks/9") return Promise.resolve({ data: page() });
      return Promise.resolve({ data: [] });
    });
  });

  it("a plain post still goes to /feed/text", async () => {
    openText();
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: "hello" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^post$/i })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/feed/text", { content: "hello" });
  });

  it("with #bars, picks a song and a line, and posts the note as an annotation", async () => {
    axiosInstance.post.mockResolvedValue({ data: { id: 1 } });
    openText();
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), {
      target: { value: "#bars it's about repetition" },
    });
    const post = screen.getByRole("button", { name: /^post$/i });
    expect(post).toBeDisabled();

    fireEvent.click(await screen.findByRole("button", { name: /First Song/ }));
    fireEvent.click(await screen.findByRole("button", { name: "This the hook, say it twice" }));
    // Blank lines are verse breaks, not choices.
    expect(screen.getAllByRole("button", { name: /Woke up|hook|Last line/ })).toHaveLength(3);
    expect(post).toBeEnabled();

    await act(async () => fireEvent.click(post));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", {
      line_index: 2,
      body: "it's about repetition",
    });
    expect(axiosInstance.post).not.toHaveBeenCalledWith("/feed/text", expect.anything());
  });

  it("needs a note, not just the tag", async () => {
    openText();
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: "#bars" } });
    fireEvent.click(await screen.findByRole("button", { name: /First Song/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Last line" }));
    expect(screen.getByRole("button", { name: /^post$/i })).toBeDisabled();
  });

  it("says when no song has lyrics yet", async () => {
    axiosInstance.get.mockResolvedValue({ data: [] });
    openText();
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: "#bars x" } });
    expect(await screen.findByText(/No songs have lyrics yet/)).toBeInTheDocument();
  });
});

describe("lyrics page", () => {
  const renderPage = (auth = { user: null, isLoggedIn: false }) =>
    render(
      <Provider store={buildMockStore({ auth: { ...auth, loading: false, error: null, claimRequests: [] } })}>
        <MemoryRouter initialEntries={["/lyrics/9"]}>
          <Routes>
            <Route path="/lyrics/:trackId" element={<LyricsPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

  it("shows the lyrics, marks noted lines, and opens a line's notes with the artist's first", async () => {
    axiosInstance.get.mockResolvedValue({
      data: page({
        annotations: [
          annotation({ id: 2, is_artist: true, username: "lyricist", body: "Wrote it on a train" }),
          annotation(),
        ],
      }),
    });
    renderPage();
    const hook = await screen.findByRole("button", { name: /This the hook, say it twice/ });
    expect(hook).toHaveTextContent("2");
    fireEvent.click(hook);
    const notes = screen.getAllByRole("article");
    expect(notes[0]).toHaveTextContent("Wrote it on a train");
    expect(notes[0]).toHaveTextContent(/Artist’s note/);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("lets a signed-in fan add a note to a line", async () => {
    axiosInstance.get.mockResolvedValue({ data: page() });
    axiosInstance.post.mockResolvedValue({ data: { id: 3 } });
    renderPage({ user: { id: 5 }, isLoggedIn: true });
    fireEvent.click(await screen.findByRole("button", { name: "Last line" }));
    fireEvent.change(screen.getByLabelText("Your note on this line"), { target: { value: "cold" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post note" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", { line_index: 3, body: "cold" });
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledTimes(2));
  });

  it("keeps notes on changed lines, with their quote", async () => {
    axiosInstance.get.mockResolvedValue({
      data: page({ detached: [annotation({ id: 4, line_index: null, line_text: "A cut line" })] }),
    });
    renderPage();
    expect(await screen.findByText("Notes on lines that changed")).toBeInTheDocument();
    expect(screen.getByText("“A cut line”")).toBeInTheDocument();
  });

  it("says when the artist hasn't added lyrics", async () => {
    axiosInstance.get.mockResolvedValue({ data: page({ lines: [] }) });
    renderPage();
    expect(await screen.findByText(/hasn’t added lyrics/)).toBeInTheDocument();
  });
});

describe("Your Music: lyrics editor", () => {
  const track = { track_id: 9, album_id: 3, position: 1, title: "First Song", lyrics: null };

  const openEditor = async (row = track) => {
    axiosInstance.get.mockResolvedValue({ data: { tracks: [row] } });
    renderWithProviders(<TrackList album={{ album_id: 3 }} />);
    fireEvent.click(await screen.findByRole("button", { name: row.lyrics ? "Lyrics ✓" : "Add lyrics" }));
  };

  it("publishes lyrics only after the rights checkbox", async () => {
    axiosInstance.put.mockResolvedValue({ data: { track: { track_id: 9, lyrics: "line one\nline two" } } });
    await openEditor();
    fireEvent.change(screen.getByLabelText(/Lyrics for/), { target: { value: "line one\nline two" } });
    const publish = screen.getByRole("button", { name: "Publish lyrics" });
    expect(publish).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/have the right to publish them/));
    await act(async () => fireEvent.click(publish));
    expect(axiosInstance.put).toHaveBeenCalledWith("/artists/me/tracks/9/lyrics", {
      lyrics: "line one\nline two",
      rights_confirmed: true,
    });
    expect(await screen.findByRole("button", { name: "Lyrics ✓" })).toBeInTheDocument();
  });

  it("removes lyrics without the checkbox", async () => {
    axiosInstance.put.mockResolvedValue({ data: { track: { track_id: 9, lyrics: null } } });
    await openEditor({ ...track, lyrics: "old" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove lyrics" })));
    expect(axiosInstance.put).toHaveBeenCalledWith("/artists/me/tracks/9/lyrics", {
      lyrics: null,
      rights_confirmed: false,
    });
    expect(await screen.findByRole("button", { name: "Add lyrics" })).toBeInTheDocument();
  });

  it("shows the server's error", async () => {
    axiosInstance.put.mockRejectedValue({ response: { data: { message: "Lyrics are too long" } } });
    await openEditor();
    fireEvent.change(screen.getByLabelText(/Lyrics for/), { target: { value: "x" } });
    fireEvent.click(screen.getByLabelText(/have the right to publish them/));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Publish lyrics" })));
    expect(await screen.findByText("Lyrics are too long")).toBeInTheDocument();
  });
});

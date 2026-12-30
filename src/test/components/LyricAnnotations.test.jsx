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
import { annotationFromFeedPost, quoteProblem, formatPromptTime } from "../../utils/lyricsApi";
import { FeedPost } from "../../components/ArtistPanel/ArtistPanel";
import UploadModal from "../../components/UploadModal/UploadModal";
import LyricsPage from "../../pages/Lyrics/LyricsPage";
import PromptPage from "../../pages/Lyrics/PromptPage";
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

describe("quote check", () => {
  it("allows up to 2 lines and 150 characters", () => {
    expect(quoteProblem("one line")).toBeNull();
    expect(quoteProblem("one\ntwo")).toBeNull();
    expect(quoteProblem("   ")).toMatch(/Type the line/);
    expect(quoteProblem("a\nb\nc")).toMatch(/2 lines/);
    expect(quoteProblem("x".repeat(151))).toMatch(/150/);
  });

  it("shows prompt times on New York time", () => {
    expect(formatPromptTime("2027-01-04T04:59:59Z")).toBe("Sun, Jan 3, 11:59 PM ET");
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

  it("marks a Bar of the week entry, and the winner", () => {
    const { unmount } = renderWithProviders(
      <ul><FeedPost post={{ ...feedPost, lyric_prompt_id: 4 }} currentUserId={5} onPlayMusic={() => {}} /></ul>
    );
    expect(screen.getByRole("link", { name: "Bar of the week entry" })).toHaveAttribute("href", "/bars/prompts/4");
    unmount();
    renderWithProviders(
      <ul><FeedPost post={{ ...feedPost, lyric_prompt_id: 4, lyric_bar_of_week: true }} currentUserId={5} onPlayMusic={() => {}} /></ul>
    );
    expect(screen.getByRole("link", { name: /🏆 Bar of the week/ })).toBeInTheDocument();
    expect(screen.queryByText("Bar of the week entry")).not.toBeInTheDocument();
  });

  it("draws a prompt post as the prompt card", () => {
    const ends = new Date(Date.now() + 86_400_000).toISOString();
    renderWithProviders(
      <ul>
        <FeedPost
          post={{
            id: 90, post_type: "text", user_id: 99, username: "StanBox",
            content: "🎤 Bar of the week: Best opener …", created_at: new Date().toISOString(),
            bar_prompt_id: 4, bar_prompt_title: "Best opener", bar_prompt_ends_at: ends, bar_prompt_entry_count: 1,
          }}
          currentUserId={5}
          onPlayMusic={() => {}}
        />
      </ul>
    );
    expect(screen.getByText("Best opener")).toBeInTheDocument();
    expect(screen.getByText(/1 entry · closes/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Enter or vote" })).toHaveAttribute("href", "/bars/prompts/4");
    expect(screen.queryByText(/^🎤 Bar of the week: Best opener/)).not.toBeInTheDocument();
  });
});

describe("composer: Bar breakdown", () => {
  const artist = { artist_id: 3, artist_name: "E2E Lyricist" };
  const openPrompt = { id: 4, title: "Best opener", open: true };
  const openComposer = () => {
    renderWithProviders(<UploadModal isOpen onClose={vi.fn()} onPostCreated={vi.fn()} />, {
      preloadedState: { auth: { user: { user_id: 5 }, isLoggedIn: true } },
    });
    fireEvent.click(screen.getByRole("button", { name: /Bar breakdown/ }));
  };
  const pickSong = async (s = song) => {
    fireEvent.change(screen.getByLabelText("Whose song?"), { target: { value: "E2E" } });
    fireEvent.click(await screen.findByRole("button", { name: "E2E Lyricist" }));
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(s.title) }));
  };
  const wire = ({ songs = [{ ...song, has_lyrics: false }], prompts = [] } = {}) =>
    axiosInstance.get.mockImplementation((url, opts) => {
      if (url === "/artists") return Promise.resolve({ data: { artists: [artist] } });
      if (url === "/lyrics/songs") return Promise.resolve({ data: opts?.params?.artist_id === 3 ? songs : [] });
      if (url === "/lyrics/tracks/9") return Promise.resolve({ data: page() });
      if (url === "/lyrics/prompts") return Promise.resolve({ data: prompts });
      return Promise.resolve({ data: [] });
    });

  it("a plain text post still goes to /feed/text, even with #bars in it", async () => {
    wire();
    renderWithProviders(<UploadModal isOpen onClose={vi.fn()} onPostCreated={vi.fn()} />, {
      preloadedState: { auth: { user: { user_id: 5 }, isLoggedIn: true } },
    });
    fireEvent.click(screen.getByRole("button", { name: /^T\s*Text$/ }));
    fireEvent.change(screen.getByPlaceholderText("What's on your mind?"), { target: { value: "#bars hello" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^post$/i })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/feed/text", { content: "#bars hello" });
  });

  it("on a song without lyrics, the fan types the line and posts it", async () => {
    wire();
    axiosInstance.post.mockResolvedValue({ data: { id: 1 } });
    openComposer();
    await pickSong();
    const post = screen.getByRole("button", { name: "Post breakdown" });
    expect(post).toBeDisabled();
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "Woke up early\non a Monday" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "grind" } });
    expect(post).toBeEnabled();
    await act(async () => fireEvent.click(post));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", {
      line_text: "Woke up early\non a Monday",
      body: "grind",
    });
    expect(await screen.findByText("Posted!")).toBeInTheDocument();
  });

  it("refuses a third line before sending", async () => {
    wire();
    openComposer();
    await pickSong();
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "a\nb\nc" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "x" } });
    expect(screen.getByText(/Quote at most 2 lines/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Post breakdown" })).toBeDisabled();
  });

  it("on a song with lyrics, the fan taps the line", async () => {
    wire({ songs: [{ ...song, has_lyrics: true }] });
    axiosInstance.post.mockResolvedValue({ data: { id: 1 } });
    openComposer();
    await pickSong();
    fireEvent.click(await screen.findByRole("button", { name: "This the hook, say it twice" }));
    expect(screen.queryByLabelText("The line")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "repetition" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post breakdown" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", { line_index: 2, body: "repetition" });
  });

  it("enters the open Bar of the week unless unticked", async () => {
    wire({ prompts: [openPrompt] });
    axiosInstance.post.mockResolvedValue({ data: { id: 1 } });
    openComposer();
    await pickSong();
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "a bar" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "x" } });
    expect(await screen.findByLabelText(/Enter Bar of the week: “Best opener”/)).toBeChecked();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post breakdown" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", {
      line_text: "a bar",
      body: "x",
      prompt_id: 4,
    });
  });

  it("shows the server's refusal", async () => {
    wire();
    axiosInstance.post.mockRejectedValue({ response: { data: { message: "You've entered this prompt 3 times already." } } });
    openComposer();
    await pickSong();
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "a bar" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "x" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post breakdown" })));
    expect(await screen.findByText(/3 times already/)).toBeInTheDocument();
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
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("without lyrics, groups breakdowns by line and lets a fan quote a new one", async () => {
    const a1 = annotation({ id: 5, line_index: null, line_text: "Typed bar", body: "first take" });
    const a2 = annotation({ id: 6, line_index: null, line_text: "typed bar!", body: "second take", user_id: 7 });
    axiosInstance.get.mockResolvedValue({
      data: page({ lines: [], detached: [a1, a2], groups: [{ line_key: "typed bar", line_text: "Typed bar", annotations: [a1, a2] }] }),
    });
    axiosInstance.post.mockResolvedValue({ data: { id: 7 } });
    renderPage({ user: { id: 5 }, isLoggedIn: true });
    expect(await screen.findByText("“Typed bar”")).toBeInTheDocument();
    expect(screen.getByText("first take")).toBeInTheDocument();
    expect(screen.getByText("second take")).toBeInTheDocument();
    // Notes on a no-lyrics song aren't "lines that changed".
    expect(screen.queryByText("Notes on lines that changed")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "new bar" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "take" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post breakdown" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", { line_text: "new bar", body: "take" });
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledTimes(2));
  });
});

describe("Bar of the week page", () => {
  const prompt = (extra = {}) => ({
    id: 4, title: "Best opener", body: "Any genre.", open: true,
    ends_at: "2027-01-04T04:59:59Z", decided_at: null, winner_annotation_id: null,
    entries: [annotation({ id: 1, prompt_id: 4, vote_count: 3 }), annotation({ id: 2, prompt_id: 4, user_id: 5, vote_count: 1 })],
    ...extra,
  });
  const renderPrompt = (auth = { user: null, isLoggedIn: false }) =>
    render(
      <Provider store={buildMockStore({ auth: { ...auth, loading: false, error: null, claimRequests: [] } })}>
        <MemoryRouter initialEntries={["/bars/prompts/4"]}>
          <Routes>
            <Route path="/bars/prompts/:promptId" element={<PromptPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

  it("shows the prompt, when it closes, and its entries in order", async () => {
    axiosInstance.get.mockResolvedValue({ data: prompt() });
    renderPrompt();
    expect(await screen.findByRole("heading", { name: "Best opener" })).toBeInTheDocument();
    expect(screen.getByText(/Closes Sun, Jan 3, 11:59 PM ET/)).toBeInTheDocument();
    expect(screen.getByText("2 entries")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
  });

  it("lets a signed-in fan enter with the prompt attached", async () => {
    axiosInstance.get.mockImplementation((url) => {
      if (url === "/lyrics/prompts/4") return Promise.resolve({ data: prompt() });
      if (url === "/artists") return Promise.resolve({ data: { artists: [{ artist_id: 3, artist_name: "E2E Lyricist" }] } });
      if (url === "/lyrics/songs") return Promise.resolve({ data: [{ ...song, has_lyrics: false }] });
      return Promise.resolve({ data: [] });
    });
    axiosInstance.post.mockResolvedValue({ data: { id: 9 } });
    renderPrompt({ user: { id: 5 }, isLoggedIn: true });
    fireEvent.change(await screen.findByLabelText("Whose song?"), { target: { value: "E2E" } });
    fireEvent.click(await screen.findByRole("button", { name: "E2E Lyricist" }));
    fireEvent.click(await screen.findByRole("button", { name: /First Song/ }));
    fireEvent.change(screen.getByLabelText("The line"), { target: { value: "opening bar" } });
    fireEvent.change(screen.getByLabelText("What does it mean?"), { target: { value: "sets it up" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post breakdown" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/tracks/9/annotations", {
      line_text: "opening bar",
      body: "sets it up",
      prompt_id: 4,
    });
  });

  it("stops offering the form after 3 entries, and says when it's closed", async () => {
    const mine = [1, 2, 3].map((id) => annotation({ id, user_id: 5, prompt_id: 4 }));
    axiosInstance.get.mockResolvedValue({ data: prompt({ entries: mine }) });
    const { unmount } = renderPrompt({ user: { id: 5 }, isLoggedIn: true });
    expect(await screen.findByText(/entered 3 times/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Whose song?")).not.toBeInTheDocument();
    unmount();
    axiosInstance.get.mockResolvedValue({
      data: prompt({ open: false, decided_at: "2027-01-04T05:00:00Z", winner_annotation_id: 1 }),
    });
    renderPrompt({ user: { id: 5 }, isLoggedIn: true });
    expect(await screen.findByText(/The winner is first below/)).toBeInTheDocument();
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

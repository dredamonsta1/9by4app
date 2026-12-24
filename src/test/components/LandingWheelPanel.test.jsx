import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, act } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "../utils";
import ArtistPanel from "../../components/ArtistPanel/ArtistPanel";
import { SETTLE_MS } from "../../components/LandingRankings/LandingRankings";
import axiosInstance from "../../utils/axiosInstance";

// The landing page with the ranking wheel (replaced the five-card Rankings
// deck), and Story 58: switching artist no longer empties the panel.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const artists = Array.from({ length: 24 }, (_, i) => ({
  artist_id: i + 1,
  artist_name: `Artist ${i + 1}`,
  genre: "Hip Hop",
  count: 30 - i,
}));

const routes = (
  <Routes>
    <Route path="/" element={<ArtistPanel />} />
    <Route path="/artist/:artistId" element={<ArtistPanel />} />
  </Routes>
);

beforeEach(() => {
  vi.clearAllMocks();
  window.history.pushState({}, "", "/artist/1");
  axiosInstance.get.mockImplementation((url) => {
    // Artist 2 never answers, so the test can look at the page mid-switch.
    if (url === "/artists/2") return new Promise(() => {});
    const one = url.match(/^\/artists\/(\d+)$/);
    if (one) return Promise.resolve({ data: { artist: artists[Number(one[1]) - 1] } });
    if (url === "/profile/list") return Promise.resolve({ data: { list: [] } });
    if (url.startsWith("/artists?") || url === "/artists") {
      return Promise.resolve({ data: { artists, hasMore: false } });
    }
    return Promise.resolve({ data: [] });
  });
});

afterEach(() => vi.useRealTimers());

describe("the landing ranking on the artist page", () => {
  it("shows the wheel and the list from 21 instead of the old Rankings box", async () => {
    renderWithProviders(routes, { preloadedState: { artists: { artists } } });

    expect(await screen.findByRole("region", { name: "Top 20 on StanBox" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "21 and up" })).toBeInTheDocument();
    expect(screen.queryByText("Rankings", { selector: "header" })).not.toBeInTheDocument();
  });

  // The wheel and list move through the ranking now, so the artist card
  // lost its ‹ #1 of 200 › arrows and the stack of cards behind it. The
  // card itself stays: it's the photo and name for artists below #20.
  it("keeps the artist card but not its stack or its own arrows", async () => {
    window.history.pushState({}, "", "/artist/22");
    renderWithProviders(routes, { preloadedState: { artists: { artists } } });

    expect(await screen.findByRole("button", { name: "Sign up to stan Artist 22" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Move through rankings" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next ranked artist" })).not.toBeInTheDocument();
  });

  it("keeps the page up while the next artist loads (Story 58)", async () => {
    renderWithProviders(routes, { preloadedState: { artists: { artists } } });
    const next = await screen.findByRole("button", { name: "Next artist" });

    vi.useFakeTimers();
    fireEvent.click(next);
    act(() => vi.advanceTimersByTime(SETTLE_MS));
    vi.useRealTimers();

    expect(window.location.pathname).toBe("/artist/2");
    expect(axiosInstance.get).toHaveBeenCalledWith("/artists/2");
    // Before: the whole panel swapped to this while artist 2 loaded.
    expect(screen.queryByText("Loading artist…")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Top 20 on StanBox" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "21 and up" })).toBeInTheDocument();
  });
});

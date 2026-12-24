import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import ArtistPanel from "../../components/ArtistPanel/ArtistPanel";
import axiosInstance from "../../utils/axiosInstance";

// Story 57: `state` is only a US state now; other artists carry `country`.
// The artist page's location tag shows whichever one the artist has.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const show = (artist) => {
  axiosInstance.get.mockImplementation((url) => {
    if (url === `/artists/${artist.artist_id}`) return Promise.resolve({ data: { artist } });
    if (url === "/profile/list") return Promise.resolve({ data: { list: [] } });
    if (url.startsWith("/artists?") || url === "/artists") {
      return Promise.resolve({ data: { artists: [artist], hasMore: false } });
    }
    return Promise.resolve({ data: [] });
  });
  renderWithProviders(<ArtistPanel />, { preloadedState: { artists: { artists: [artist] } } });
};

beforeEach(() => vi.clearAllMocks());

describe("the artist location tag", () => {
  it("shows a US artist's state, not the country", async () => {
    show({ artist_id: 1, artist_name: "Eminem", count: 1, state: "Michigan", country: "United States" });
    expect(await screen.findByText("Michigan")).toBeInTheDocument();
    expect(screen.queryByText("United States")).not.toBeInTheDocument();
  });

  it("shows the country when there's no state", async () => {
    show({ artist_id: 2, artist_name: "Stormzy", count: 1, state: null, country: "United Kingdom" });
    expect(await screen.findByText("United Kingdom")).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import RecentlyAdded from "../../components/RecentlyAdded/RecentlyAdded";
import axiosInstance from "../../utils/axiosInstance";

// Story 13: the newest artists, so a new artist with no clout can be found
// by browsing.

vi.mock("../../utils/axiosInstance", () => ({ default: { get: vi.fn() } }));

const artists = [
  { artist_id: 130490, artist_name: "GawdHunter", image_url: "https://img.example/g.jpg" },
  { artist_id: 130489, artist_name: "Wubzy", image_url: "https://img.example/w.jpg" },
];

beforeEach(() => vi.clearAllMocks());

describe("RecentlyAdded", () => {
  it("shows the newest artists from /artists/recent, in the order given", async () => {
    axiosInstance.get.mockResolvedValue({ data: artists });
    renderWithProviders(<RecentlyAdded onArtistClick={vi.fn()} />);

    const shelf = await screen.findByRole("region", { name: "Recently added" });
    expect(axiosInstance.get).toHaveBeenCalledWith("/artists/recent");
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["NewGawdHunter", "NewWubzy"]);
    expect(shelf).toHaveTextContent("Add them to your Top 20 to rank them.");
  });

  it("opens the artist that's clicked", async () => {
    axiosInstance.get.mockResolvedValue({ data: artists });
    const onArtistClick = vi.fn();
    renderWithProviders(<RecentlyAdded onArtistClick={onArtistClick} />);

    fireEvent.click(await screen.findByRole("button", { name: /Wubzy/ }));
    expect(onArtistClick).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 130489 }));
  });

  it("renders nothing, not an empty box, when there's no one or the request fails", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: [] });
    const { container, unmount } = renderWithProviders(<RecentlyAdded onArtistClick={vi.fn()} className="box" />);
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    unmount();

    axiosInstance.get.mockRejectedValueOnce(new Error("down"));
    const second = renderWithProviders(<RecentlyAdded onArtistClick={vi.fn()} className="box" />);
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledTimes(2));
    expect(second.container).toBeEmptyDOMElement();
  });
});

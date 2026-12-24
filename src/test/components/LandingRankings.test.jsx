import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, within, act } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import LandingRankings, { SETTLE_MS } from "../../components/LandingRankings/LandingRankings";
import Top20Wheel, { ringDelta } from "../../components/Top20Wheel/Top20Wheel";
import RankingsRest from "../../components/RankingsRest/RankingsRest";

// The landing ranking: #1-20 on the wheel, #21 onward in a list below it.

const artist = (id, count = 5) => ({ artist_id: id, artist_name: `Artist ${id}`, genre: "Hip Hop", count });
// 25 ranked, then 3 with no clout (the API puts those in name order).
const catalogue = [
  ...Array.from({ length: 25 }, (_, i) => artist(i + 1, 30 - i)),
  artist(26, 0),
  artist(27, 0),
  artist(28, 0),
];

const headlineName = () => screen.getByRole("heading", { level: 2, name: /^Artist \d+$/ }).textContent;

beforeEach(() => vi.clearAllMocks());

describe("LandingRankings", () => {
  it("puts #1-20 on the wheel and #21 onward in the list", () => {
    renderWithProviders(<LandingRankings artists={catalogue} onSelect={vi.fn()} />);

    expect(screen.getByRole("region", { name: "Top 20 on StanBox" })).toBeInTheDocument();
    expect(screen.getByText("01 / 20")).toBeInTheDocument();

    const list = screen.getByRole("region", { name: "21 and up" });
    const rows = within(list).getAllByRole("link", { name: /Artist \d+/ });
    expect(rows[0]).toHaveTextContent("21");
    expect(rows[0]).toHaveTextContent("Artist 21");
    expect(within(list).queryByText("Artist 20")).not.toBeInTheDocument();
  });

  it("names the filter on both parts", () => {
    renderWithProviders(<LandingRankings artists={catalogue} filterLabel="R&B" onSelect={vi.fn()} />);
    expect(screen.getByRole("region", { name: "Top 20 · R&B" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "21 and up · R&B" })).toBeInTheDocument();
  });

  describe("turning the wheel", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("opens the artist in front only once it stops, replacing history", () => {
      const onSelect = vi.fn();
      renderWithProviders(<LandingRankings artists={catalogue} onSelect={onSelect} />);

      const next = screen.getByRole("button", { name: "Next artist" });
      fireEvent.click(next);
      fireEvent.click(next);
      fireEvent.click(next);
      expect(onSelect).not.toHaveBeenCalled();

      act(() => vi.advanceTimersByTime(SETTLE_MS));
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 4 }), { replace: true });
    });

    it("opens straight away when the front cover is clicked", () => {
      const onSelect = vi.fn();
      renderWithProviders(<LandingRankings artists={catalogue} onSelect={onSelect} />);

      fireEvent.click(screen.getByRole("button", { name: "Open Artist 1" }));
      expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 1 }));
    });
  });
});

describe("Top20Wheel", () => {
  const top = catalogue.slice(0, 20).map((a, i) => ({ ...a, position: i + 1 }));

  it("turns with the arrows and the keyboard, around the ring", () => {
    renderWithProviders(<Top20Wheel artists={top} />);
    expect(headlineName()).toBe("Artist 1");

    fireEvent.click(screen.getByRole("button", { name: "Previous artist" }));
    expect(headlineName()).toBe("Artist 20");
    expect(screen.getByText("20 / 20")).toBeInTheDocument();

    const stage = screen.getByRole("region", { name: "Top 20" });
    fireEvent.keyDown(stage, { key: "ArrowRight" });
    fireEvent.keyDown(stage, { key: "ArrowRight" });
    expect(headlineName()).toBe("Artist 2");
    fireEvent.keyDown(stage, { key: "End" });
    expect(headlineName()).toBe("Artist 20");
  });

  it("follows the open artist without reporting it as a turn", () => {
    const onActiveChange = vi.fn();
    const { rerender } = renderWithProviders(<Top20Wheel artists={top} activeId={1} onActiveChange={onActiveChange} />);
    rerender(<Top20Wheel artists={top} activeId={7} onActiveChange={onActiveChange} />);

    expect(headlineName()).toBe("Artist 7");
    expect(onActiveChange).not.toHaveBeenCalled();
  });

  it("reports the viewer's own turns", () => {
    const onActiveChange = vi.fn();
    renderWithProviders(<Top20Wheel artists={top} onActiveChange={onActiveChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Next artist" }));
    expect(onActiveChange).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 2 }));
  });

  it("adds the front artist to your Top 20, and says when it's already there", () => {
    const onAdd = vi.fn();
    const { rerender } = renderWithProviders(<Top20Wheel artists={top} onAdd={onAdd} inList={new Set()} />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add to your Top 20" }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 1 }));

    rerender(<Top20Wheel artists={top} onAdd={onAdd} inList={new Set([1])} />);
    expect(screen.getByRole("button", { name: "✓ In your Top 20" })).toBeDisabled();
  });

  it("is a still grid with reduced motion", () => {
    window.matchMedia.mockImplementation((q) => ({
      matches: q.includes("reduce"),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const onOpen = vi.fn();
    renderWithProviders(<Top20Wheel artists={top} onOpen={onOpen} />);

    expect(screen.queryByRole("button", { name: "Next artist" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: /Artist 3$/ }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 3 }));
    window.matchMedia.mockImplementation((q) => ({
      matches: false,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  });

  it("measures distance the short way round the ring", () => {
    expect(ringDelta(19, 0, 20)).toBe(-1);
    expect(ringDelta(1, 0, 20)).toBe(1);
    expect(ringDelta(10, 0, 20)).toBe(10);
  });
});

describe("RankingsRest", () => {
  const rest = catalogue.slice(20).map((a, i) => ({ ...a, position: i + 21 }));

  it("numbers ranked rows and puts the rest, unnumbered, under a break", () => {
    renderWithProviders(<RankingsRest title="21 and up" artists={rest} />);

    expect(screen.getByRole("heading", { name: /21 and up/ })).toHaveTextContent("5 ranked");
    const items = screen.getAllByRole("listitem");
    // 21-25 ranked, then the break, then the 3 with no clout.
    expect(items[4]).toHaveTextContent("25");
    expect(items[5]).toHaveTextContent("Not ranked yet");
    expect(items[6]).toHaveTextContent("Artist 26");
    expect(items[6].querySelector("a span").textContent).toBe("");
  });

  it("has no break when everyone is ranked", () => {
    renderWithProviders(<RankingsRest title="21 and up" artists={rest.slice(0, 5)} />);
    expect(screen.queryByText("Not ranked yet")).not.toBeInTheDocument();
  });

  it("adds a row's artist to your Top 20", () => {
    const onAdd = vi.fn();
    renderWithProviders(<RankingsRest title="21 and up" artists={rest} onAdd={onAdd} inList={new Set([22])} />);

    fireEvent.click(screen.getByRole("button", { name: "Add Artist 21 to your Top 20" }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ artist_id: 21 }));
    expect(screen.getByRole("button", { name: "Artist 22 is in your Top 20" })).toBeDisabled();
  });

  it("scrolls inside its own box and asks for more when its end comes into view", () => {
    let observed;
    const Original = global.IntersectionObserver;
    global.IntersectionObserver = class {
      constructor(cb, opts) {
        observed = { cb, opts };
      }
      observe() {}
      disconnect() {}
    };
    const onNeedMore = vi.fn();
    renderWithProviders(
      <RankingsRest title="21 and up" artists={rest} onNeedMore={onNeedMore} hasMore loadingMore={false} />
    );

    expect(observed.opts.root).toBe(screen.getByTestId("rankings-rest-scroller"));
    act(() => observed.cb([{ isIntersecting: true }]));
    expect(onNeedMore).toHaveBeenCalledTimes(1);
    global.IntersectionObserver = Original;
  });

  it("says when the list is complete", () => {
    renderWithProviders(<RankingsRest title="21 and up" artists={rest} onNeedMore={vi.fn()} hasMore={false} />);
    expect(screen.getByText("That's everyone.")).toBeInTheDocument();
  });
});

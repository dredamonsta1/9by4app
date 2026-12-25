import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, act, renderHook } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "../utils";
import {
  REACTIONS,
  FLOAT_MS,
  RATE_LIMIT,
  createRateLimiter,
  isReaction,
  useRoomReactions,
} from "../../components/Rooms/roomReactions";
import EmojiPicker from "../../components/Rooms/EmojiPicker";
import Room from "../../components/Rooms/Room";
import axiosInstance from "../../utils/axiosInstance";

// Story 62: an emoji picker in the room chat, and live reactions that float
// over the stage for everyone in the room (web and iOS send the same JSON).

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

// A fake LiveKit: the room connects at once, `publishData` is recorded, and
// the test delivers data messages through the captured `useDataChannel`
// callback as if someone else in the room sent them.
const lk = vi.hoisted(() => ({ onData: null, publishData: null, participants: [] }));

vi.mock("livekit-client", () => ({
  Track: { Source: { Camera: "camera", Microphone: "microphone" } },
  DataPacket_Kind: { RELIABLE: 0, LOSSY: 1 },
}));

vi.mock("@livekit/components-react", async () => {
  const { useEffect } = await import("react");
  return {
    LiveKitRoom: ({ children, onConnected }) => {
      useEffect(() => {
        onConnected?.();
      }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return children;
    },
    useLocalParticipant: () => ({
      localParticipant: {
        identity: "1",
        metadata: '{"role":"listener","userId":1}',
        publishData: lk.publishData,
      },
    }),
    useParticipants: () => lk.participants,
    useDataChannel: (cb) => {
      lk.onData = cb;
    },
    useTracks: () => [],
    AudioTrack: () => null,
    VideoTrack: () => null,
  };
});

const deliver = (from, message) =>
  act(() =>
    lk.onData({ from: { identity: from }, payload: new TextEncoder().encode(JSON.stringify(message)) })
  );

const sent = () => lk.publishData.mock.calls.map(([bytes, kind]) => ({ ...JSON.parse(new TextDecoder().decode(bytes)), kind }));

const floating = () => screen.getByTestId("reaction-layer").textContent;

const renderRoom = async () => {
  window.history.pushState({ usr: { token: "t" } }, "", "/rooms/9");
  renderWithProviders(
    <Routes>
      <Route path="/rooms/:id" element={<Room />} />
    </Routes>,
    { preloadedState: { auth: { user: { user_id: 1, username: "me" }, isLoggedIn: true } } }
  );
  await screen.findByText("Room Chat");
};

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom has no scrolling; the chat scrolls to its newest message.
  Element.prototype.scrollIntoView = vi.fn();
  lk.publishData = vi.fn();
  lk.participants = [];
  axiosInstance.get.mockImplementation((url) => {
    if (url === "/rooms/9") return Promise.resolve({ data: { room_id: 9, title: "Listening party", host_username: "host" } });
    if (url === "/moderation/blocks") return Promise.resolve({ data: { blocks: [{ user_id: 66 }] } });
    return Promise.resolve({ data: {} });
  });
});

afterEach(() => vi.useRealTimers());

describe("reaction rules", () => {
  it("accepts only the room's own reactions", () => {
    expect(REACTIONS.every(isReaction)).toBe(true);
    expect(isReaction("hello")).toBe(false);
    expect(isReaction("🍆")).toBe(false);
    expect(isReaction(undefined)).toBe(false);
  });

  it("limits each sender separately, and lets them go again once the window passes", () => {
    const allow = createRateLimiter(2, 1000);
    expect(allow("a", 0)).toBe(true);
    expect(allow("a", 10)).toBe(true);
    expect(allow("a", 20)).toBe(false);
    expect(allow("b", 20)).toBe(true);
    expect(allow("a", 1005)).toBe(true);
  });
});

describe("useRoomReactions", () => {
  beforeEach(() => vi.useFakeTimers());

  it("shows the viewer's reaction, sends it, and removes it after it floats", () => {
    const send = vi.fn();
    const { result } = renderHook(() => useRoomReactions(send));

    act(() => result.current.react("🔥"));
    expect(result.current.reactions).toEqual([expect.objectContaining({ emoji: "🔥", mine: true })]);
    expect(send).toHaveBeenCalledWith({ type: "reaction", payload: { emoji: "🔥" } });

    act(() => vi.advanceTimersByTime(FLOAT_MS));
    expect(result.current.reactions).toEqual([]);
  });

  it("doesn't let the viewer spam past the limit", () => {
    const send = vi.fn();
    const { result } = renderHook(() => useRoomReactions(send));
    act(() => {
      for (let i = 0; i < RATE_LIMIT + 3; i++) result.current.react("👏");
    });
    expect(send).toHaveBeenCalledTimes(RATE_LIMIT);
  });

  it("drops a flood from one person, and anything that isn't a reaction", () => {
    const { result } = renderHook(() => useRoomReactions(vi.fn()));
    act(() => {
      for (let i = 0; i < 20; i++) result.current.receive("7", { emoji: "😂" });
      result.current.receive("8", { emoji: "<script>" });
      result.current.receive("8", {});
    });
    expect(result.current.reactions).toHaveLength(RATE_LIMIT);
  });
});

describe("EmojiPicker", () => {
  it("opens, picks an emoji, and closes", () => {
    const onPick = vi.fn();
    renderWithProviders(<EmojiPicker onPick={onPick} />);

    const toggle = screen.getByRole("button", { name: "Add emoji" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: "🎤" }));

    expect(onPick).toHaveBeenCalledWith("🎤");
    expect(screen.queryByRole("group", { name: "Emoji" })).not.toBeInTheDocument();
  });

  it("closes on Escape", () => {
    renderWithProviders(<EmojiPicker onPick={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Add emoji" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Emoji" })).not.toBeInTheDocument();
  });
});

describe("the live room", () => {
  it("puts a picked emoji into the chat box and sends it with the message", async () => {
    await renderRoom();
    const box = screen.getByRole("textbox", { name: "Chat message" });
    fireEvent.change(box, { target: { value: "this is " } });

    fireEvent.click(screen.getByRole("button", { name: "Add emoji" }));
    fireEvent.click(screen.getByRole("button", { name: "🔥" }));
    expect(box).toHaveValue("this is 🔥");

    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(sent()).toEqual([{ type: "chat", payload: { username: "me", text: "this is 🔥" }, kind: 0 }]);
  });

  it("sends a reaction to the room (lossy) and floats it on your own screen", async () => {
    await renderRoom();
    fireEvent.click(screen.getByRole("button", { name: "React ❤️" }));

    expect(sent()).toEqual([{ type: "reaction", payload: { emoji: "❤️" }, kind: 1 }]);
    expect(floating()).toBe("❤️");
  });

  it("floats other people's reactions, but not a blocked person's", async () => {
    await renderRoom();
    // The block list loads on entry.
    await act(async () => {});

    deliver("7", { type: "reaction", payload: { emoji: "💯" } });
    deliver("66", { type: "reaction", payload: { emoji: "🔥" } });
    expect(floating()).toBe("💯");
  });

  it("ignores reactions that aren't on the list", async () => {
    await renderRoom();
    deliver("7", { type: "reaction", payload: { emoji: "spam spam spam" } });
    expect(floating()).toBe("");
  });
});

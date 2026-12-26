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
const lk = vi.hoisted(() => ({ onData: null, publishData: null, participants: [], myMeta: '{"role":"listener","userId":1}' }));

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
        metadata: lk.myMeta,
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

const deliver = (from, message, metadata = "") =>
  act(() =>
    lk.onData({ from: { identity: from, metadata }, payload: new TextEncoder().encode(JSON.stringify(message)) })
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
  lk.myMeta = '{"role":"listener","userId":1}';
  axiosInstance.get.mockImplementation((url) => {
    if (url === "/rooms/9") return Promise.resolve({ data: { room_id: 9, title: "Listening party", host_username: "host", host_artist_id: 12 } });
    if (url === "/artists/12/emotes") {
      return Promise.resolve({ data: { artist_id: 12, emotes: [{ emote_id: 1, code: "fire", image_url: "https://img/fire.png" }] } });
    }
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

// Story 62b: the host's custom emotes. Fans with the host in their Top 20
// get "emotes": true in their server-signed room metadata; only they can
// send emotes, and emotes from anyone else aren't shown.
describe("custom emotes in the live room", () => {
  const fanMeta = '{"role":"listener","userId":7,"emotes":true}';

  it("lets a Top 20 fan send the host's emote as a reaction", async () => {
    lk.myMeta = '{"role":"listener","userId":1,"emotes":true}';
    await renderRoom();

    fireEvent.click(await screen.findByRole("button", { name: "React :fire:" }));

    expect(sent()).toEqual([{ type: "reaction", payload: { emote: "fire" }, kind: 1 }]);
    expect(screen.getByTestId("reaction-layer").querySelector("img")).toHaveAttribute("src", "https://img/fire.png");
  });

  it("shows them locked to everyone else, with why", async () => {
    await renderRoom();
    await screen.findByRole("button", { name: "Add emoji" });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "React :fire:" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add emoji" }));
    expect(screen.getByRole("button", { name: ":fire:" })).toBeDisabled();
    expect(screen.getByText(/to your Top 20 to use these/)).toBeInTheDocument();
  });

  it("floats an emote only from a sender whose room pass allows it", async () => {
    await renderRoom();
    await act(async () => {});

    deliver("8", { type: "reaction", payload: { emote: "fire" } }, '{"role":"listener","userId":8}');
    expect(screen.getByTestId("reaction-layer").querySelector("img")).toBeNull();

    deliver("7", { type: "reaction", payload: { emote: "fire" } }, fanMeta);
    expect(screen.getByTestId("reaction-layer").querySelector("img")).not.toBeNull();
  });

  it("turns :code: into the emote in chat, only for allowed senders", async () => {
    await renderRoom();
    await act(async () => {});

    deliver("7", { type: "chat", payload: { username: "fan", text: "this is :fire:" } }, fanMeta);
    deliver("8", { type: "chat", payload: { username: "rando", text: "me too :fire:" } }, '{"role":"listener","userId":8}');

    expect(screen.getByRole("img", { name: ":fire:" })).toBeInTheDocument();
    expect(screen.getByText("me too :fire:")).toBeInTheDocument();
  });
});

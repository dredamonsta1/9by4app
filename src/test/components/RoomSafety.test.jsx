import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { renderHook, act, waitFor } from "@testing-library/react";
import { isBlocked, participantUserId, useBlockedUserIds } from "../../components/Rooms/roomSafety";
import axiosInstance from "../../utils/axiosInstance";

// Report and block in web live rooms (the iOS app has them, NineByFourIos #58).

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("participantUserId", () => {
  it("reads the user id from the token metadata", () => {
    expect(participantUserId({ identity: "12", metadata: '{"role":"listener","userId":12}' })).toBe(12);
  });

  it("falls back to the identity, which is the user id as a string", () => {
    expect(participantUserId({ identity: "34", metadata: "" })).toBe(34);
    expect(participantUserId("56")).toBe(56);
  });

  it("is null for anything that isn't a real user id", () => {
    expect(participantUserId(undefined)).toBeNull();
    expect(participantUserId({ identity: "guest-abc", metadata: "{oops" })).toBeNull();
    expect(participantUserId("0")).toBeNull();
  });
});

describe("isBlocked", () => {
  const blocked = new Set([5]);

  it("matches a participant, or a chat message's sender identity", () => {
    expect(isBlocked({ identity: "5", metadata: "" }, blocked)).toBe(true);
    expect(isBlocked("5", blocked)).toBe(true);
    expect(isBlocked({ identity: "6", metadata: "" }, blocked)).toBe(false);
    expect(isBlocked(undefined, blocked)).toBe(false);
  });
});

describe("useBlockedUserIds", () => {
  it("loads the viewer's blocks on entry", async () => {
    axiosInstance.get.mockResolvedValue({ data: { blocks: [{ user_id: 5 }, { user_id: "9" }] } });
    const { result } = renderHook(() => useBlockedUserIds());

    await waitFor(() => expect([...result.current[0]].sort()).toEqual([5, 9]));
    expect(axiosInstance.get).toHaveBeenCalledWith("/moderation/blocks");
  });

  it("adds someone blocked from inside the room straight away", async () => {
    axiosInstance.get.mockResolvedValue({ data: { blocks: [] } });
    const { result } = renderHook(() => useBlockedUserIds());

    act(() => result.current[1](12));
    expect(result.current[0].has(12)).toBe(true);
  });

  it("still works if the blocks list can't load", async () => {
    axiosInstance.get.mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useBlockedUserIds());

    act(() => result.current[1]("7"));
    expect(result.current[0].has(7)).toBe(true);
  });
});

// Room.jsx renders LiveKit components that need a live room, so these pin
// the decisions in the source rather than mounting it.
describe("Room.jsx", () => {
  const room = fs.readFileSync(path.resolve(process.cwd(), "src/components/Rooms/Room.jsx"), "utf8");
  const code = room.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("plays audio per visible person, so a blocked person isn't heard", () => {
    expect(code).not.toMatch(/<RoomAudioRenderer/);
    expect(code).toMatch(/visible\s*\n?\s*\.filter\(\(p\) => p\.identity !== myIdentity\)/);
    expect(code).toMatch(/<ParticipantAudio/);
  });

  it("drops blocked senders' messages and offers report and block on others", () => {
    expect(code).toMatch(/if \(isBlocked\(senderIdentity, blockedRef\.current\)\) return;/);
    expect(code).toMatch(/<ModerationMenu/);
    expect(code).toMatch(/reportTarget=\{\{ type: "user", id: userId/);
    expect(code).toMatch(/!isMe && \(\s*<PersonMenu/);
  });
});

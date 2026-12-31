import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import NotificationBell, { POLL_MS } from "../../components/Notifications/NotificationBell";
import { describe as describeNotification, shortAgo } from "../../utils/notificationsApi";

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

vi.mock("../../utils/axiosInstance", () => ({ default: { get: vi.fn(), post: vi.fn() } }));
import axiosInstance from "../../utils/axiosInstance";

const minsAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();
const follow = { id: 3, kind: "follow", actor_id: 5, actor_username: "fantwo", actor_image: null, created_at: minsAgo(5), read_at: null };
const comment = {
  id: 2, kind: "comment", actor_id: 5, actor_username: "fantwo", post_type: "text", post_id: 19,
  comment_preview: "this is hard", created_at: minsAgo(120), read_at: minsAgo(60),
};
const win = { id: 1, kind: "bar_win", actor_id: null, prompt_id: 4, prompt_title: "Best opener", created_at: minsAgo(3000), read_at: null };

const wire = ({ count = 2, page = { notifications: [follow, comment, win], unread_count: 2, next_before: null }, older } = {}) => {
  axiosInstance.get.mockImplementation((url, opts) => {
    if (url === "/notifications/unread-count") return Promise.resolve({ data: { unread_count: count } });
    if (url === "/notifications") {
      if (opts?.params?.before) return Promise.resolve({ data: older });
      return Promise.resolve({ data: page });
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
  axiosInstance.post.mockResolvedValue({ data: { marked: 2, unread_count: 0 } });
};

const renderBell = () =>
  render(
    <MemoryRouter>
      <NotificationBell />
    </MemoryRouter>
  );

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.useRealTimers());

describe("NotificationBell", () => {
  it("shows the unread count on the bell", async () => {
    wire({ count: 2 });
    renderBell();
    expect(await screen.findByRole("button", { name: "Notifications, 2 unread" })).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("shows no badge at zero, and 99+ for lots", async () => {
    wire({ count: 0 });
    const { unmount } = renderBell();
    expect(await screen.findByRole("button", { name: "Notifications" })).toBeInTheDocument();
    unmount();
    wire({ count: 250 });
    renderBell();
    expect(await screen.findByText("99+")).toBeInTheDocument();
  });

  it("opening lists them, marks all read, and keeps new ones highlighted", async () => {
    wire();
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: "Notifications, 2 unread" }));
    const panel = await screen.findByRole("region", { name: "Notifications" });
    expect(await within(panel).findByText("@fantwo followed you")).toBeInTheDocument();
    expect(within(panel).getByText("@fantwo commented on your post")).toBeInTheDocument();
    expect(within(panel).getByText("“this is hard”")).toBeInTheDocument();
    expect(within(panel).getByText("Your breakdown won Bar of the week")).toBeInTheDocument();
    expect(within(panel).getByText("“Best opener”")).toBeInTheDocument();
    expect(within(panel).getAllByText("(new)")).toHaveLength(2);
    expect(axiosInstance.post).toHaveBeenCalledWith("/notifications/read", {});
    expect(await screen.findByRole("button", { name: "Notifications" })).toHaveAttribute("aria-expanded", "true");
  });

  it("doesn't mark anything when nothing is unread", async () => {
    wire({ count: 0, page: { notifications: [comment], unread_count: 0, next_before: null } });
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: "Notifications" }));
    await screen.findByText("@fantwo commented on your post");
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });

  it("each one goes to the right place and closes the panel", async () => {
    wire();
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: /Notifications/ }));
    await userEvent.click(await screen.findByText("@fantwo followed you"));
    expect(mockNavigate).toHaveBeenLastCalledWith("/profile/5");
    expect(screen.queryByRole("region", { name: "Notifications" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Notifications/ }));
    await userEvent.click(await screen.findByText("Your breakdown won Bar of the week"));
    expect(mockNavigate).toHaveBeenLastCalledWith("/bars/prompts/4");
  });

  it("says so when empty", async () => {
    wire({ count: 0, page: { notifications: [], unread_count: 0, next_before: null } });
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: "Notifications" }));
    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    wire();
    axiosInstance.get.mockImplementation((url) =>
      url === "/notifications" ? Promise.reject(new Error("500")) : Promise.resolve({ data: { unread_count: 1 } })
    );
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: /Notifications/ }));
    expect(await screen.findByText("Couldn’t load notifications.")).toBeInTheDocument();
    wire();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("@fantwo followed you")).toBeInTheDocument();
  });

  it("loads older ones", async () => {
    wire({
      page: { notifications: [follow], unread_count: 1, next_before: 3 },
      older: { notifications: [comment], unread_count: 0, next_before: null },
    });
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: /Notifications/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Show older" }));
    expect(await screen.findByText("@fantwo commented on your post")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/notifications", { params: { before: 3 } });
    expect(screen.queryByRole("button", { name: "Show older" })).not.toBeInTheDocument();
  });

  it("Escape closes it and returns focus to the bell", async () => {
    wire();
    renderBell();
    await userEvent.click(await screen.findByRole("button", { name: /Notifications/ }));
    await screen.findByText("@fantwo followed you");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Notifications" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Notifications/ })).toHaveFocus();
  });

  it("checks again every minute, and a failed check keeps the badge", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    wire({ count: 1 });
    renderBell();
    expect(await screen.findByText("1")).toBeInTheDocument();
    axiosInstance.get.mockRejectedValue(new Error("offline"));
    await act(async () => {
      vi.advanceTimersByTime(POLL_MS);
    });
    expect(screen.getByText("1")).toBeInTheDocument();
    wire({ count: 4 });
    await act(async () => {
      vi.advanceTimersByTime(POLL_MS);
    });
    expect(await screen.findByText("4")).toBeInTheDocument();
  });
});

describe("notification helpers", () => {
  it("formats short times", () => {
    const now = Date.parse("2026-12-30T12:00:00Z");
    expect(shortAgo("2026-12-30T11:59:40Z", now)).toBe("just now");
    expect(shortAgo("2026-12-30T11:55:00Z", now)).toBe("5m");
    expect(shortAgo("2026-12-30T09:00:00Z", now)).toBe("3h");
    expect(shortAgo("2026-12-28T12:00:00Z", now)).toBe("2d");
    expect(shortAgo("2026-11-01T12:00:00Z", now)).toBe("Nov 1");
  });

  it("links comments to your profile and handles unknown kinds", () => {
    expect(describeNotification(comment).to).toBe("/profile");
    expect(describeNotification({ id: 9, kind: "mystery" })).toEqual({ to: "/", text: "New activity" });
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JobHealth, { ago } from "../../components/Admin/JobHealth";

vi.mock("../../utils/axiosInstance", () => ({ default: { get: vi.fn() } }));
import axiosInstance from "../../utils/axiosInstance";

const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();

const health = (ai = {}) => ({
  checked_at: new Date().toISOString(),
  healthy: true,
  jobs: [
    { name: "auto-enrich", command: "npm run auto-enrich", expected_hours: 24, age_hours: 2.4, status: "ok", error: null },
    { name: "enrich-tracks", command: "npm run enrich-tracks", expected_hours: 24, age_hours: 1344, status: "stale", error: null },
    { name: "artist-digest", command: "npm run artist-digest", expected_hours: 168, age_hours: null, status: "silent", error: null },
  ],
  data_freshness: [
    { name: "newest album written", detail: "any album job", expected_hours: 168, age_hours: 5, status: "ok", error: null },
  ],
  data_quality: [
    { name: "artist photos shared", detail: "304 after repair", baseline: 304, alert_above: 400, value: 1200, status: "high", error: null },
  ],
  ai: {
    status: "ok",
    breaker: { open: false, open_until: null, reason: null },
    features: [
      { name: "moderation", status: "ok", last_ok_at: hoursAgo(0.2), last_error_at: null, last_error: null },
      { name: "music_personality", status: "no_calls_yet", last_ok_at: null, last_error_at: null, last_error: null },
    ],
    unchecked_posts: 0,
    error: null,
    ...ai,
  },
});

const row = (name) => screen.getByText(name).closest("tr");

beforeEach(() => vi.clearAllMocks());

describe("Admin Job Health", () => {
  it("shows Gemini, the jobs, freshness and quality", async () => {
    axiosInstance.get.mockResolvedValue({ data: health() });
    render(<JobHealth />);

    expect(await screen.findByText("AI (Gemini)")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/admin/job-health");
    expect(within(row("Moderation")).getByText("OK")).toBeInTheDocument();
    expect(within(row("Moderation")).getByText("12 min ago")).toBeInTheDocument();
    expect(within(row("Music Personality")).getByText("No calls yet")).toBeInTheDocument();
    expect(within(row("auto-enrich")).getByText("2.4 h ago")).toBeInTheDocument();
    expect(within(row("enrich-tracks")).getByText("Stale")).toBeInTheDocument();
    expect(within(row("enrich-tracks")).getByText("56 days ago")).toBeInTheDocument();
    expect(within(row("artist-digest")).getByText("Never ran")).toBeInTheDocument();
    expect(within(row("artist-digest")).getByText("7 days")).toBeInTheDocument();
    expect(within(row("artist photos shared")).getByText("High")).toBeInTheDocument();
    expect(within(row("artist photos shared")).getByText("1,200")).toBeInTheDocument();
    expect(screen.getByText("All healthy")).toBeInTheDocument();
    expect(screen.getByText(/No posts waiting/)).toBeInTheDocument();
  });

  it("says when Gemini calls are paused, why, and how many posts wait for a check", async () => {
    const data = health({
      status: "down",
      breaker: { open: true, open_until: new Date(Date.now() + 600_000).toISOString(), reason: "[402] Your prepayment credits are depleted" },
      features: [
        { name: "moderation", status: "failing", last_ok_at: hoursAgo(30), last_error_at: hoursAgo(0.5), last_error: "[402] Your prepayment credits are depleted" },
      ],
      unchecked_posts: 3,
    });
    data.healthy = false;
    axiosInstance.get.mockResolvedValue({ data });
    render(<JobHealth />);

    expect(await screen.findByText("Down")).toBeInTheDocument();
    expect(screen.getByText(/Calls are paused until .*credits are depleted.*AI Studio/)).toBeInTheDocument();
    expect(within(row("Moderation")).getByText("Failing")).toBeInTheDocument();
    expect(within(row("Moderation")).getByText("30 h ago")).toBeInTheDocument();
    expect(screen.getByText(/3 posts waiting for a moderation check/)).toBeInTheDocument();
    expect(screen.getByText("Needs a look")).toBeInTheDocument();
  });

  it("shows an error when it can't load, and Refresh tries again", async () => {
    axiosInstance.get.mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce({ data: health() });
    render(<JobHealth />);

    expect(await screen.findByText("Couldn't load job health.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByText("AI (Gemini)")).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load job health.")).not.toBeInTheDocument();
  });

  it("handles a response from before the AI section existed", async () => {
    const data = health();
    delete data.ai;
    axiosInstance.get.mockResolvedValue({ data });
    render(<JobHealth />);

    expect(await screen.findByText("Scheduled jobs")).toBeInTheDocument();
    expect(screen.queryByText("AI (Gemini)")).not.toBeInTheDocument();
  });
});

describe("ago", () => {
  it("reads naturally", () => {
    expect(ago(null)).toBe("never");
    expect(ago(0.001)).toBe("just now");
    expect(ago(0.5)).toBe("30 min ago");
    expect(ago(5.24)).toBe("5.2 h ago");
    expect(ago(72)).toBe("3 days ago");
  });
});

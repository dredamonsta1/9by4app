import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../utils";
import EventCard from "../../components/Events/EventCard";
import ReportsQueue from "../../components/Admin/ReportsQueue";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), patch: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";

beforeEach(() => vi.clearAllMocks());

const event = {
  event_id: 7, user_id: 5, username: "host", title: "Rooftop session", event_date: "2027-01-15",
  venue: "The Roof", address: "12 Main St", address_visibility: "public", address_visible: true,
  source: "stanbox", my_rsvp: null, is_mine: false,
};

describe("reporting an event", () => {
  it("files the report against the event itself", async () => {
    axiosInstance.get.mockResolvedValue({ data: { reasons: ["spam", "other"] } });
    axiosInstance.post.mockResolvedValue({ data: { reported: true } });
    renderWithProviders(<EventCard event={event} currentUser={{ id: 9, role: "user" }} />);
    await userEvent.click(screen.getByRole("button", { name: /more options for @host/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Report this event" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getAllByRole("radio")[0]);
    await userEvent.click(within(dialog).getByRole("button", { name: /report|submit|send/i }));
    expect(axiosInstance.post).toHaveBeenCalledWith(
      "/moderation/report",
      expect.objectContaining({ target_type: "event", target_id: 7 })
    );
  });
});

const reports = [
  { report_id: 1, target_type: "event", target_id: 7, reason: "spam", detail: "fake party", status: "pending",
    created_at: "2026-12-27T20:00:00Z", reporter_username: "fan1", reported_username: "host",
    target_preview: "Rooftop session · Jan 15, 2027 · The Roof" },
  { report_id: 5, target_type: "post", target_id: 19720, reason: "self_harm", detail: null, status: "pending",
    created_at: "2026-11-28T04:20:00Z", reporter_username: "appReview", reported_username: "9by4Sports",
    target_preview: "Darnold to start" },
];

describe("admin Reports queue", () => {
  beforeEach(() => {
    axiosInstance.get.mockResolvedValue({ data: { reports } });
    axiosInstance.patch.mockResolvedValue({ data: {} });
  });

  it("lists waiting reports and passes the count up", async () => {
    const onCount = vi.fn();
    render(<ReportsQueue onCountChange={onCount} />);
    expect(await screen.findByText("Rooftop session · Jan 15, 2027 · The Roof")).toBeInTheDocument();
    expect(screen.getByText("“fake party”")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/admin/reports", { params: { status: "pending" } });
    expect(onCount).toHaveBeenLastCalledWith(2);
  });

  it("dismisses a report and drops it from the list", async () => {
    const onCount = vi.fn();
    render(<ReportsQueue onCountChange={onCount} />);
    const item = await screen.findByLabelText("Report 5");
    await userEvent.click(within(item).getByRole("button", { name: "Dismiss" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/reports/5", { status: "dismissed" });
    expect(screen.queryByLabelText("Report 5")).not.toBeInTheDocument();
    expect(onCount).toHaveBeenLastCalledWith(1);
  });

  it("deletes a reported event, then closes the report as dealt with", async () => {
    axiosInstance.delete.mockResolvedValue({ data: {} });
    render(<ReportsQueue />);
    const item = await screen.findByLabelText("Report 1");
    await userEvent.click(within(item).getByRole("button", { name: "Delete event" }));
    expect(axiosInstance.delete).toHaveBeenCalledWith("/events/7");
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/reports/1", { status: "actioned" });
  });

  it("only offers Delete event on event reports", async () => {
    render(<ReportsQueue />);
    const post = await screen.findByLabelText("Report 5");
    expect(within(post).queryByRole("button", { name: "Delete event" })).not.toBeInTheDocument();
  });

  it("keeps the report open when the delete fails", async () => {
    axiosInstance.delete.mockRejectedValue({ response: { status: 500, data: { message: "Failed to delete event." } } });
    render(<ReportsQueue />);
    const item = await screen.findByLabelText("Report 1");
    await userEvent.click(within(item).getByRole("button", { name: "Delete event" }));
    expect(await within(item).findByRole("alert")).toHaveTextContent("Failed to delete event.");
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("says so when the server can't load them", async () => {
    axiosInstance.get.mockRejectedValue({ response: { data: { message: "Could not load reports." } } });
    render(<ReportsQueue />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load reports.");
  });
});

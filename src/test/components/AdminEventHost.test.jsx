import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserAudit from "../../components/Admin/UserAudit";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";

const users = [
  { user_id: 9, username: "promoter", email: "p@x.test", role: "user", post_count: 0, created_at: "2026-12-27", is_event_host: false, invites_left: 0 },
  { user_id: 10, username: "already", email: "a@x.test", role: "user", post_count: 0, created_at: "2026-12-26", is_event_host: true, invites_left: 0 },
];

beforeEach(() => {
  vi.clearAllMocks();
  axiosInstance.get.mockResolvedValue({ data: { users, total: 2 } });
});

const row = async (name) => (await screen.findByText(name)).closest("tr");

describe("User Audit: event hosts", () => {
  it("shows who is already a host", async () => {
    render(<UserAudit />);
    expect(await screen.findByLabelText("already is an event host")).toBeChecked();
    expect(screen.getByLabelText("promoter is an event host")).not.toBeChecked();
  });

  it("approves someone as a host", async () => {
    axiosInstance.patch.mockResolvedValue({ data: { user_id: 9, username: "promoter", is_event_host: true } });
    render(<UserAudit />);
    const r = await row("promoter");
    await userEvent.click(within(r).getByLabelText("promoter is an event host"));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/users/9/event-host", { is_event_host: true });
    expect(await within(r).findByText("Host")).toBeInTheDocument();
    expect(within(r).getByLabelText("promoter is an event host")).toBeChecked();
  });

  it("removes a host", async () => {
    axiosInstance.patch.mockResolvedValue({ data: { user_id: 10, username: "already", is_event_host: false } });
    render(<UserAudit />);
    await userEvent.click(within(await row("already")).getByLabelText("already is an event host"));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/users/10/event-host", { is_event_host: false });
    expect(await screen.findByLabelText("already is an event host")).not.toBeChecked();
  });

  it("keeps the old state and says why when it fails", async () => {
    axiosInstance.patch.mockRejectedValue({ response: { data: { message: "User not found." } } });
    render(<UserAudit />);
    const r = await row("promoter");
    await userEvent.click(within(r).getByLabelText("promoter is an event host"));
    expect(await within(r).findByRole("alert")).toHaveTextContent("User not found.");
    expect(within(r).getByLabelText("promoter is an event host")).not.toBeChecked();
  });
});

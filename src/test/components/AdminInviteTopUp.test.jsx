import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UserAudit from "../../components/Admin/UserAudit";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";

const users = [
  { user_id: 7764, username: "dcking92", email: "d@x.test", role: "user", post_count: 0, created_at: "2026-12-27", invites_left: 0 },
  { user_id: 7714, username: "5starxjdott", email: "s@x.test", role: "user", post_count: 2, created_at: "2026-12-26", invites_left: 3 },
];

beforeEach(() => {
  vi.clearAllMocks();
  axiosInstance.get.mockResolvedValue({ data: { users, total: 2 } });
});

const row = async (name) => (await screen.findByText(name)).closest("tr");

describe("User Audit: adding invites", () => {
  it("shows each person's invite count", async () => {
    render(<UserAudit />);
    expect(await screen.findByLabelText("dcking92 has 0 invites")).toBeInTheDocument();
    expect(screen.getByLabelText("5starxjdott has 3 invites")).toBeInTheDocument();
  });

  it("adds the chosen number for that person and shows the new total", async () => {
    axiosInstance.patch.mockResolvedValue({ data: { user_id: 7764, username: "dcking92", invites_left: 5 } });
    render(<UserAudit />);
    const r = await row("dcking92");
    const input = within(r).getByLabelText("Invites to add for dcking92");
    await userEvent.clear(input);
    await userEvent.type(input, "5");
    await userEvent.click(within(r).getByRole("button", { name: "Add" }));

    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/users/7764/invites", { add: 5 });
    expect(await within(r).findByLabelText("dcking92 has 5 invites")).toBeInTheDocument();
    expect(within(r).getByRole("status")).toHaveTextContent("+5");
    // The other row is untouched.
    expect(screen.getByLabelText("5starxjdott has 3 invites")).toBeInTheDocument();
  });

  it("defaults to adding 3", async () => {
    axiosInstance.patch.mockResolvedValue({ data: { invites_left: 6 } });
    render(<UserAudit />);
    await userEvent.click(within(await row("5starxjdott")).getByRole("button", { name: "Add" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/users/7714/invites", { add: 3 });
  });

  it("won't send an empty or out-of-range amount", async () => {
    render(<UserAudit />);
    const r = await row("dcking92");
    const input = within(r).getByLabelText("Invites to add for dcking92");
    await userEvent.clear(input);
    expect(within(r).getByRole("button", { name: "Add" })).toBeDisabled();
    await userEvent.type(input, "501");
    expect(within(r).getByRole("button", { name: "Add" })).toBeDisabled();
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("shows the server's message when it fails, and keeps the old count", async () => {
    axiosInstance.patch.mockRejectedValue({ response: { data: { message: "User not found." } } });
    render(<UserAudit />);
    const r = await row("dcking92");
    await userEvent.click(within(r).getByRole("button", { name: "Add" }));
    expect(await within(r).findByRole("alert")).toHaveTextContent("User not found.");
    expect(within(r).getByLabelText("dcking92 has 0 invites")).toBeInTheDocument();
  });
});

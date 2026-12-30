import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SignupSources from "../../components/Admin/SignupSources";

vi.mock("../../utils/axiosInstance", () => ({ default: { get: vi.fn() } }));
import axiosInstance from "../../utils/axiosInstance";

const sources = {
  totals: [
    { platform: "ios", last_7d: 2, last_30d: 2, all_time: 2 },
    { platform: "web", last_7d: 1, last_30d: 1, all_time: 1 },
    { platform: "other", last_7d: 0, last_30d: 0, all_time: 0 },
    { platform: "unknown", last_7d: 6, last_30d: 9, all_time: 38 },
  ],
  recent: [
    { user_id: 7850, username: "newfan", created_at: new Date(Date.now() - 12 * 60_000).toISOString(), platform: "ios" },
    { user_id: 7846, username: "cupcake22", created_at: new Date(Date.now() - 8 * 3_600_000).toISOString(), platform: "unknown" },
  ],
};

beforeEach(() => vi.clearAllMocks());

describe("SignupSources (admin)", () => {
  it("shows counts per platform with plain labels", async () => {
    axiosInstance.get.mockResolvedValue({ data: sources });
    render(<SignupSources />);
    const table = await screen.findByRole("table", { name: "Signups by platform" });
    const ios = within(table).getByText("iPhone app").closest("tr");
    expect(within(ios).getAllByRole("cell").map((c) => c.textContent)).toEqual(["iPhone app", "2", "2", "2"]);
    expect(within(table).getByText("Website")).toBeInTheDocument();
    expect(within(table).getByText("Before tracking")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/admin/signup-sources");
  });

  it("lists the newest accounts with where they came from", async () => {
    axiosInstance.get.mockResolvedValue({ data: sources });
    render(<SignupSources />);
    const table = await screen.findByRole("table", { name: "Newest accounts" });
    const row = within(table).getByText("@newfan").closest("tr");
    expect(within(row).getByText("12 min ago")).toBeInTheDocument();
    expect(within(row).getByText("iPhone app")).toBeInTheDocument();
  });

  it("says so when it can't load, and Refresh tries again", async () => {
    axiosInstance.get.mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce({ data: sources });
    render(<SignupSources />);
    expect(await screen.findByText("Couldn't load signup sources.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByRole("table", { name: "Signups by platform" })).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load signup sources.")).not.toBeInTheDocument();
  });

  it("handles no accounts", async () => {
    axiosInstance.get.mockResolvedValue({ data: { ...sources, recent: [] } });
    render(<SignupSources />);
    expect(await screen.findByText("No accounts yet.")).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, act } from "@testing-library/react";
import { renderWithProviders } from "../utils";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";
import BarPrompts, { promptStatus } from "../../components/Admin/BarPrompts";

const future = new Date(Date.now() + 3 * 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

const rows = [
  { id: 3, title: "Scheduled one", starts_at: future, ends_at: future, posted_at: null, entry_count: 0 },
  { id: 2, title: "Live one", starts_at: past, ends_at: future, posted_at: past, entry_count: 4 },
  { id: 1, title: "Old one", starts_at: past, ends_at: past, posted_at: past, decided_at: past, winner_annotation_id: 9, entry_count: 7 },
];

beforeEach(() => {
  vi.clearAllMocks();
  axiosInstance.get.mockResolvedValue({ data: rows });
});

describe("Admin: Bar of the week", () => {
  it("lists prompts with scheduled ones, and their status", async () => {
    renderWithProviders(<BarPrompts />);
    expect(await screen.findByRole("link", { name: "Live one" })).toHaveAttribute("href", "/bars/prompts/2");
    expect(axiosInstance.get).toHaveBeenCalledWith("/lyrics/prompts", { params: { include: "scheduled" } });
    expect(screen.getByText("Scheduled")).toBeInTheDocument();
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByText("Closed · winner picked")).toBeInTheDocument();
  });

  it("posts a prompt now when no start is set", async () => {
    axiosInstance.post.mockResolvedValue({ data: { id: 4 } });
    renderWithProviders(<BarPrompts />);
    await screen.findByText("Live one");
    fireEvent.change(screen.getByLabelText("Prompt"), { target: { value: " Best opener " } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post prompt now" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/lyrics/prompts", { title: "Best opener" });
    expect(axiosInstance.get).toHaveBeenCalledTimes(2);
  });

  it("schedules one for later, sending the start as ISO", async () => {
    axiosInstance.post.mockResolvedValue({ data: { id: 4 } });
    renderWithProviders(<BarPrompts />);
    await screen.findByText("Live one");
    fireEvent.change(screen.getByLabelText("Prompt"), { target: { value: "Later" } });
    fireEvent.change(screen.getByLabelText("Goes out (blank = now)"), { target: { value: "2027-01-04T09:00" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Schedule prompt" })));
    const body = axiosInstance.post.mock.calls[0][1];
    expect(body.title).toBe("Later");
    expect(body.starts_at).toBe(new Date("2027-01-04T09:00").toISOString());
  });

  it("asks twice before deleting", async () => {
    axiosInstance.delete.mockResolvedValue({});
    renderWithProviders(<BarPrompts />);
    await screen.findByText("Live one");
    const del = screen.getAllByRole("button", { name: "Delete" })[1];
    fireEvent.click(del);
    expect(axiosInstance.delete).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm delete" })));
    expect(axiosInstance.delete).toHaveBeenCalledWith("/lyrics/prompts/2");
  });

  it("shows the server's error", async () => {
    axiosInstance.post.mockRejectedValue({ response: { data: { message: "The prompt must end after it starts, and in the future." } } });
    renderWithProviders(<BarPrompts />);
    await screen.findByText("Live one");
    fireEvent.change(screen.getByLabelText("Prompt"), { target: { value: "x" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Post prompt now" })));
    expect(await screen.findByText(/must end after it starts/)).toBeInTheDocument();
  });

  it("calls a prompt past its end but not yet judged 'Closing'", () => {
    expect(promptStatus({ posted_at: past, ends_at: past, decided_at: null }).label).toBe("Closing");
  });
});

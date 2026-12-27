import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import Signup from "../../components/Signup/Signup";
import axiosInstance from "../../utils/axiosInstance";

// A taken username shows up while typing, with free alternatives, and a
// clash at the last step keeps the code: pick another name and finish.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const OPEN = { mode: "open", cap: 200, remaining: 150, invite_required: false };
const replies = (availability) => (url, opts) => {
  if (url === "/auth/signup-status") return Promise.resolve({ data: OPEN });
  if (url === "/auth/username-available") return Promise.resolve({ data: availability(opts.params.name) });
  return Promise.resolve({ data: { suggestions: [] } });
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("checking the username as you type", () => {
  it("says a free name is available", async () => {
    axiosInstance.get.mockImplementation(replies(() => ({ available: true, suggestions: [] })));
    renderWithProviders(<Signup />);
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "newfan" } });
    expect(await screen.findByText("✓ newfan is available")).toBeInTheDocument();
  });

  it("says a taken name is taken, offers alternatives, and won't send a code for it", async () => {
    axiosInstance.get.mockImplementation(
      replies((name) =>
        name === "andre"
          ? { available: false, reason: "taken", message: "That username is taken.", suggestions: ["andre_27", "andre604"] }
          : { available: true, suggestions: [] }
      )
    );
    renderWithProviders(<Signup />);
    fireEvent.change(screen.getByPlaceholderText("email@example.com"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "andre" } });

    expect(await screen.findByText("That username is taken.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send code" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "andre_27" }));
    expect(screen.getByPlaceholderText("username")).toHaveValue("andre_27");
    expect(await screen.findByText("✓ andre_27 is available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send code" })).not.toBeDisabled();
  });

  it("never blocks signup on a check that didn't answer clearly", async () => {
    axiosInstance.get.mockImplementation(replies(() => ({})));
    renderWithProviders(<Signup />);
    fireEvent.change(screen.getByPlaceholderText("email@example.com"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "newfan" } });
    await new Promise((r) => setTimeout(r, 450));
    expect(screen.getByRole("button", { name: "Send code" })).not.toBeDisabled();
  });
});

describe("a clash at the last step", () => {
  it("asks for another name and finishes with the same code, no second email", async () => {
    axiosInstance.get.mockImplementation(replies((name) => ({ available: name !== "andre", suggestions: [] })));
    axiosInstance.post
      .mockResolvedValueOnce({ data: {} }) // send-code
      .mockRejectedValueOnce({ response: { status: 409, data: { message: "That username is taken.", reason: "username_taken" } } })
      .mockResolvedValueOnce({ data: { token: "t", user: { id: 9 } } })
      .mockResolvedValue({ data: {} });
    renderWithProviders(<Signup />);

    fireEvent.change(screen.getByPlaceholderText("email@example.com"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "newfan" } });
    await screen.findByText("✓ newfan is available");
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    fireEvent.change(await screen.findByLabelText("Sign-up code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    expect(await screen.findByText(/was just taken\. Pick another and finish with the same code/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New username"), { target: { value: "newfan_2" } });
    await screen.findByText("✓ newfan_2 is available");
    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalledTimes(3));
    const sendCodes = axiosInstance.post.mock.calls.filter(([url]) => url === "/auth/send-code");
    expect(sendCodes).toHaveLength(1);
    expect(axiosInstance.post.mock.calls[2]).toEqual(["/auth/verify-code", expect.objectContaining({ code: "123456", username: "newfan_2" })]);
  });
});

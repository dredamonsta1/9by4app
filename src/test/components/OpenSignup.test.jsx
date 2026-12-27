import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "../utils";
import Signup from "../../components/Signup/Signup";
import JoinGate from "../../components/JoinGate/JoinGate";
import GuestAddPrompt from "../../components/GuestAddPrompt/GuestAddPrompt";
import axiosInstance from "../../utils/axiosInstance";

// Story 48 round 1: while signup is open, anyone joins with an email code
// and a username (no count of spots is shown). When it's
// invite-only, the invite code is back and /signup is the waitlist.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

const statusReply = (status) => (url) => {
  if (url === "/auth/signup-status") return Promise.resolve({ data: status });
  return Promise.resolve({ data: { suggestions: [] } });
};
const OPEN = { mode: "open", cap: 200, remaining: 143, invite_required: false };
const INVITE = { mode: "invite", cap: 200, remaining: null, invite_required: true };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("Join StanBox while signup is open", () => {
  it("asks for no invite code, and shows no count of spots left", async () => {
    axiosInstance.get.mockImplementation(statusReply(OPEN));
    renderWithProviders(<Signup />);

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledWith("/auth/signup-status"));
    await waitFor(() => expect(screen.queryByLabelText("Invite Code")).not.toBeInTheDocument());
    expect(screen.queryByText(/spots? left/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/143/)).not.toBeInTheDocument();
  });

  it("signs up with just the email code and a username", async () => {
    axiosInstance.get.mockImplementation(statusReply(OPEN));
    axiosInstance.post
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { token: "t", user: { id: 9, username: "newfan" } } });
    renderWithProviders(<Signup />);
    await waitFor(() => expect(screen.queryByLabelText("Invite Code")).not.toBeInTheDocument());

    fireEvent.change(screen.getByPlaceholderText("email@example.com"), { target: { value: "New@Fan.com" } });
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "newfan" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    fireEvent.change(await screen.findByLabelText("Sign-up code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalledTimes(2));
    expect(axiosInstance.post).toHaveBeenLastCalledWith("/auth/verify-code", {
      email: "new@fan.com",
      code: "123456",
      username: "newfan",
    });
  });

  it("asks for the invite code again when it's invite-only", async () => {
    axiosInstance.get.mockImplementation(statusReply(INVITE));
    renderWithProviders(<Signup />);
    expect(await screen.findByLabelText("Invite Code")).toBeInTheDocument();
  });

  it("treats a failed status check as invite-only, today's rule", async () => {
    axiosInstance.get.mockImplementation((url) =>
      url === "/auth/signup-status" ? Promise.reject(new Error("down")) : Promise.resolve({ data: { suggestions: [] } })
    );
    renderWithProviders(<Signup />);
    expect(await screen.findByLabelText("Invite Code")).toBeInTheDocument();
  });
});

describe("/signup", () => {
  const route = (
    <Routes>
      <Route path="*" element={<JoinGate />} />
    </Routes>
  );

  it("is the Join StanBox form while open", async () => {
    axiosInstance.get.mockImplementation(statusReply(OPEN));
    renderWithProviders(route);
    expect(await screen.findByRole("heading", { name: "Join StanBox" })).toBeInTheDocument();
  });

  it("is 'make your own list' when invite-only and you have no invite", async () => {
    axiosInstance.get.mockImplementation(statusReply(INVITE));
    renderWithProviders(route);
    expect(await screen.findByRole("heading", { name: "Go ahead and make your own list" })).toBeInTheDocument();
  });

  it("is the form when invite-only and you came with an invite", async () => {
    axiosInstance.get.mockImplementation(statusReply(INVITE));
    localStorage.setItem("stanbox_invite", JSON.stringify({ code: "7K3QM2XH", inviter_username: "junovale" }));
    renderWithProviders(route);
    expect(await screen.findByRole("heading", { name: "Join StanBox" })).toBeInTheDocument();
    expect(screen.getByLabelText("Invite Code")).toHaveValue("7K3QM2XH");
  });
});

describe("the Sign up to stan prompt", () => {
  it("says Join StanBox while signup is open", async () => {
    axiosInstance.get.mockImplementation(statusReply(OPEN));
    renderWithProviders(<GuestAddPrompt artistName="Juno Vale" onClose={vi.fn()} />);
    expect(await screen.findByRole("link", { name: "Join StanBox" })).toHaveAttribute("href", "/signup");
    expect(screen.getByText(/Join StanBox and Juno Vale is your first pick/)).toBeInTheDocument();
  });
});

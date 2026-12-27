import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "../utils";
import InviteLanding from "../../pages/InviteLanding/InviteLanding";
import Signup from "../../components/Signup/Signup";
import InvitesPanel from "../../components/InvitesPanel/InvitesPanel";
import GuestListBuilder from "../../components/GuestList/GuestListBuilder";
import SecretListManager from "../../components/Admin/SecretListManager";
import Welcome from "../../pages/Welcome/Welcome";
import axiosInstance from "../../utils/axiosInstance";

// Story 48 round 2: invite links, the artist's suggested first pick, the
// "make your own list" page (the secret waitlist), and your invites.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const ARTIST_INVITE = { inviter_username: "junovale", artist_id: 12, artist_name: "Juno Vale", artist_image_url: "https://img/j.png", has_invites: true };

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("/i/:code", () => {
  it("remembers the invite and goes to the join page", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: ARTIST_INVITE });
    window.history.pushState({}, "", "/i/7k3qm2xh");
    renderWithProviders(
      <Routes>
        <Route path="/i/:code" element={<InviteLanding />} />
        <Route path="/signup" element={<p>join page</p>} />
      </Routes>
    );
    expect(await screen.findByText("join page")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("stanbox_invite"))).toMatchObject({ code: "7K3QM2XH", artist_id: 12 });
  });
});

describe("signing up with an invite", () => {
  const open = { mode: "open", cap: 200, remaining: 100, invite_required: false };

  it("says who invited you, sends the code, and suggests the artist on /welcome", async () => {
    localStorage.setItem("stanbox_invite", JSON.stringify({ code: "7K3QM2XH", ...ARTIST_INVITE }));
    axiosInstance.get.mockImplementation((url) =>
      Promise.resolve({ data: url === "/auth/signup-status" ? open : { suggestions: [] } })
    );
    axiosInstance.post
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { token: "t", user: { id: 9 }, suggested_artist_id: 12 } })
      .mockResolvedValue({ data: {} });
    renderWithProviders(<Signup />);

    expect(await screen.findByText("Juno Vale invited you to StanBox.")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("email@example.com"), { target: { value: "fan@x.com" } });
    fireEvent.change(screen.getByPlaceholderText("username"), { target: { value: "newfan" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    fireEvent.change(await screen.findByLabelText("Sign-up code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Activate account" }));

    await waitFor(() => expect(localStorage.getItem("stanbox_invite")).toBeNull());
    expect(axiosInstance.post.mock.calls[1]).toEqual(["/auth/verify-code", expect.objectContaining({ invite_code: "7K3QM2XH" })]);
    expect(JSON.parse(localStorage.getItem("stanbox_suggested_artist"))).toMatchObject({ artist_id: 12, artist_name: "Juno Vale" });
  });
});

describe("/welcome after an artist's invite", () => {
  it("suggests the artist first, and only adds them if you say so", async () => {
    localStorage.setItem("stanbox_suggested_artist", JSON.stringify({ artist_id: 12, artist_name: "Juno Vale", image_url: null }));
    axiosInstance.get.mockResolvedValue({ data: { list: [] } });
    axiosInstance.post.mockResolvedValue({ data: { position: 1 } });
    renderWithProviders(<Welcome />, { preloadedState: { auth: { user: { id: 9 }, isLoggedIn: true }, profileList: { list: [], loaded: true } } });

    expect(screen.getByText(/You came from Juno Vale's invite/)).toBeInTheDocument();
    expect(axiosInstance.post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add Juno Vale" }));
    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalledWith(expect.stringMatching(/\/profile\/list\/12$/)));
    expect(localStorage.getItem("stanbox_suggested_artist")).toBeNull();
  });
});

describe("InvitesPanel", () => {
  it("shows the link and what unlocks invites", async () => {
    axiosInstance.get.mockResolvedValueOnce({
      data: { code: "7K3QM2XH", link: "https://onstanbox.com/i/7K3QM2XH", invites_left: 0, granted: null, closed: true, needs_artists: 2 },
    });
    renderWithProviders(<InvitesPanel />);
    expect(await screen.findByDisplayValue("https://onstanbox.com/i/7K3QM2XH")).toBeInTheDocument();
    expect(screen.getByText("Add 2 more artists to your Top 20 to get 3 invites.")).toBeInTheDocument();
  });

  it("speaks to fans for an artist's 50", async () => {
    axiosInstance.get.mockResolvedValueOnce({
      data: { code: "X", link: "https://onstanbox.com/i/X", invites_left: 50, granted: "artist", closed: true, needs_artists: 0 },
    });
    renderWithProviders(<InvitesPanel />);
    expect(await screen.findByRole("heading", { name: /Invite your fans/ })).toHaveTextContent("50 left");
  });
});

describe("make your own list (the secret waitlist)", () => {
  it("picks artists, confirms the email, and saves the list", async () => {
    axiosInstance.get.mockResolvedValue({
      data: { artists: [1, 2, 3].map((id) => ({ artist_id: id, artist_name: `Artist ${id}`, image_url: null })) },
    });
    axiosInstance.post.mockResolvedValue({ data: { saved: 3 } });
    renderWithProviders(<GuestListBuilder />);

    fireEvent.click(screen.getByRole("button", { name: "Hip Hop" }));
    for (const n of [1, 2, 3]) fireEvent.click(await screen.findByRole("button", { name: `Artist ${n}` }));
    fireEvent.click(screen.getByRole("button", { name: "Save my list" }));
    fireEvent.change(screen.getByLabelText(/tell you when your spot opens/), { target: { value: "Guest@X.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send me a code" }));
    fireEvent.change(await screen.findByLabelText(/Enter the 6-digit code/), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Save my list" }));

    expect(await screen.findByRole("heading", { name: "Your list is saved" })).toBeInTheDocument();
    expect(axiosInstance.post).toHaveBeenCalledWith("/auth/send-code", { email: "guest@x.com" });
    expect(axiosInstance.post).toHaveBeenLastCalledWith("/guest-lists", { email: "guest@x.com", code: "123456", artist_ids: [1, 2, 3] });
    expect(screen.queryByText(/waitlist/i)).not.toBeInTheDocument();
  });

  it("needs at least 3 artists", async () => {
    renderWithProviders(<GuestListBuilder />);
    expect(screen.getByRole("button", { name: "Save my list" })).toBeDisabled();
    expect(screen.getByText("Pick at least 3 more")).toBeInTheDocument();
  });
});

describe("SecretListManager", () => {
  it("shows the picks and lets someone in", async () => {
    axiosInstance.get.mockResolvedValueOnce({
      data: { lists: [{ guest_list_id: 4, email: "guest@x.com", status: "pending", updated_at: "2027-02-02", artists: [{ artist_id: 85, artist_name: "Michael Jackson" }, { artist_id: 4, artist_name: "Drake" }] }] },
    });
    axiosInstance.post.mockResolvedValueOnce({ data: { approved: true, email_sent: true } });
    renderWithProviders(<SecretListManager />);

    expect(await screen.findByText("Michael Jackson, Drake")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Let them in" }));
    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(axiosInstance.post).toHaveBeenCalledWith("/admin/guest-lists/4/approve");
  });
});

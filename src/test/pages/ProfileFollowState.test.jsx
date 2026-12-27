// The Follow button on someone else's profile must start from whether you
// actually follow them. It used to be hard-coded to "Follow", so after
// following someone their profile said "Follow" again.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { buildMockStore } from "../utils";
import ProfilePage from "../../pages/profile/ProfilePage";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("../../components/CreateArtistForm/CreateArtistForm", () => ({ default: () => null }));
vi.mock("../../components/Messages/MessagesPanel", () => ({ default: () => null }));
vi.mock("../../components/MessageButton", () => ({ default: () => null }));

import axiosInstance from "../../utils/axiosInstance";

const ME = 1;
const THEM = 2;

function mockApi({ iFollow, theirFollowers = [] }) {
  axiosInstance.get.mockImplementation((url) => {
    if (url.startsWith("/profile/list")) return Promise.resolve({ data: { list: [] } });
    if (url === `/users/${ME}/following`)
      return Promise.resolve({ data: iFollow ? [{ user_id: THEM, username: "them" }] : [] });
    if (url === `/users/${THEM}/followers`) return Promise.resolve({ data: theirFollowers });
    if (url.includes("/followers") || url.includes("/following")) return Promise.resolve({ data: [] });
    if (url.startsWith("/feed/user/")) return Promise.resolve({ data: [] });
    if (url.startsWith("/profile/user/")) return Promise.resolve({ data: { list: [] } });
    if (url === `/users/${THEM}/profile`) return Promise.resolve({ data: { user_id: THEM, username: "them" } });
    return Promise.resolve({ data: {} });
  });
}

function renderTheirProfile() {
  localStorage.setItem("token", "t");
  return render(
    <Provider
      store={buildMockStore({
        auth: { user: { id: ME, user_id: ME, username: "me" }, token: "t" },
        profileList: { list: [], loading: false, error: null },
      })}
    >
      <MemoryRouter initialEntries={[`/profile/${THEM}`]}>
        <Routes>
          <Route path="/profile/:userId" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
}

describe("Follow button on someone else's profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("says Unfollow when you already follow them", async () => {
    mockApi({ iFollow: true, theirFollowers: [{ user_id: ME, username: "me" }] });
    renderTheirProfile();
    expect(await screen.findByRole("button", { name: "Unfollow" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Follow" })).not.toBeInTheDocument();
  });

  it("says Follow when you don't", async () => {
    mockApi({ iFollow: false });
    renderTheirProfile();
    expect(await screen.findByRole("button", { name: "Follow" })).toBeInTheDocument();
  });

  it("never claims Follow before it knows", async () => {
    let release;
    axiosInstance.get.mockImplementation((url) => {
      if (url === `/users/${ME}/following`) return new Promise((r) => { release = r; });
      if (url.startsWith("/profile/list")) return Promise.resolve({ data: { list: [] } });
      if (url.startsWith("/profile/user/")) return Promise.resolve({ data: { list: [] } });
      return Promise.resolve({ data: [] });
    });
    renderTheirProfile();
    await waitFor(() => expect(release).toBeTypeOf("function"));
    expect(screen.queryByRole("button", { name: "Follow" })).not.toBeInTheDocument();
    release({ data: [{ user_id: THEM, username: "them" }] });
    expect(await screen.findByRole("button", { name: "Unfollow" })).toBeInTheDocument();
  });

  it("following them flips the button to Unfollow", async () => {
    mockApi({ iFollow: false });
    axiosInstance.post.mockResolvedValue({ data: {} });
    renderTheirProfile();
    await userEvent.click(await screen.findByRole("button", { name: "Follow" }));
    expect(axiosInstance.post).toHaveBeenCalledWith(`/users/${THEM}/follow`);
    expect(await screen.findByRole("button", { name: "Unfollow" })).toBeInTheDocument();
  });
});

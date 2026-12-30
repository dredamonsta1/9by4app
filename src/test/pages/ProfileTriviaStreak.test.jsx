// The daily trivia streak sits beside the Top 20 count on a profile, once
// the person has played.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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

const THEM = 2;

function mockApi(stats) {
  axiosInstance.get.mockImplementation((url) => {
    if (url === `/trivia/users/${THEM}/stats`) return Promise.resolve({ data: stats });
    if (url.startsWith("/profile/list") || url.startsWith("/profile/user/")) return Promise.resolve({ data: { list: [] } });
    if (url.includes("/followers") || url.includes("/following") || url.startsWith("/feed/user/")) return Promise.resolve({ data: [] });
    if (url === `/users/${THEM}/profile`) return Promise.resolve({ data: { user_id: THEM, username: "them" } });
    return Promise.resolve({ data: {} });
  });
}

const renderTheirProfile = () => {
  localStorage.setItem("token", "t");
  return render(
    <Provider store={buildMockStore({ auth: { user: { id: 1, user_id: 1 }, token: "t" }, profileList: { list: [], loading: false, error: null } })}>
      <MemoryRouter initialEntries={[`/profile/${THEM}`]}>
        <Routes>
          <Route path="/profile/:userId" element={<ProfilePage />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );
};

describe("trivia streak on the profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("shows the streak beside the Top 20 count", async () => {
    mockApi({ streak: 4, best_streak: 9, answered: 12, correct: 8 });
    renderTheirProfile();
    expect(await screen.findByText("🔥 4")).toBeInTheDocument();
    expect(screen.getByText("Trivia streak").closest("div")).toHaveAttribute("title", "Best: 9 days · 8 of 12 right");
  });

  it("stays hidden for someone who hasn't played", async () => {
    mockApi({ streak: 0, best_streak: 0, answered: 0, correct: 0 });
    renderTheirProfile();
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledWith(`/trivia/users/${THEM}/stats`));
    expect(screen.queryByText("Trivia streak")).not.toBeInTheDocument();
  });
});

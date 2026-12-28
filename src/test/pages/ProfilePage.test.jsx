import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { renderWithProviders, buildMockStore } from "../utils";
import ProfilePage from "../../pages/profile/ProfilePage";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

// Heavy children — this file is about the profile shell, not their internals.
vi.mock("../../components/CreateArtistForm/CreateArtistForm", () => ({
  default: () => <div data-testid="create-artist-form" />,
}));
vi.mock("../../components/Messages/MessagesPanel", () => ({
  default: () => <div data-testid="messages-panel" />,
}));
vi.mock("../../components/StanCard/StanCard", () => ({
  default: () => <div data-testid="stan-card" />,
}));
vi.mock("../../components/ArtistCommunity/ArtistCommunity", () => ({
  default: () => <div data-testid="artist-community" />,
}));
vi.mock("../../components/FollowButton", () => ({
  default: () => <button type="button">Follow</button>,
}));
vi.mock("../../components/MessageButton", () => ({
  default: () => <button type="button">Message</button>,
}));

import axiosInstance from "../../utils/axiosInstance";

const LEGACY_KEY = "cratesfyi_profile_mode";

// ProfilePage dispatches fetchProfileList() on mount, which overwrites the
// preloaded slice with whatever /profile/list returns. renderOwnProfile keeps
// the two in agreement — otherwise every assertion races a reset to [].
let listFixture = [];

const renderOwnProfile = (profileList = []) => {
  listFixture = profileList;
  return renderWithProviders(<ProfilePage />, {
    preloadedState: {
      auth: { user: { id: 1, user_id: 1, username: "testuser" }, token: "t" },
      profileList: { list: profileList, loading: false, error: null },
    },
  });
};

// The Fan/Artist toggle was retired: the profile is a fan-side identity
// artifact, and artists reach their business surface via /artist-dashboard.
describe("ProfilePage — fan-side only", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    listFixture = [];
    // Shape matters: fetchProfileList feeds its payload straight into the
    // reducer, so a bare {} leaves state.profileList.list undefined and the
    // page crashes on profileList.filter(Boolean).
    axiosInstance.get.mockImplementation((url) => {
      if (url.startsWith("/profile/list")) {
        return Promise.resolve({ data: { list: listFixture } });
      }
      if (url.startsWith("/profile/suggestions")) {
        return Promise.resolve({ data: [] });
      }
      if (url.includes("/followers") || url.includes("/following")) {
        return Promise.resolve({ data: [] });
      }
      if (url.startsWith("/feed/user/")) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: {} });
    });
  });

  it("renders no Fan/Artist mode toggle", async () => {
    renderOwnProfile();

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(screen.queryByRole("button", { name: /^fan$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^artist$/i })).not.toBeInTheDocument();
  });

  it("clears the retired profile-mode key out of localStorage on mount", async () => {
    localStorage.setItem(LEGACY_KEY, "artist");

    renderOwnProfile();

    await waitFor(() => expect(localStorage.getItem(LEGACY_KEY)).toBeNull());
  });

  it("leaves the still-functional CTA dismissal key alone", async () => {
    // cratesfyi_cta_dismissed is live per the auth-wall rules — renaming or
    // clearing it would re-show the sticky CTA to everyone who dismissed it.
    localStorage.setItem("cratesfyi_cta_dismissed", "1");
    localStorage.setItem(LEGACY_KEY, "artist");

    renderOwnProfile();

    await waitFor(() => expect(localStorage.getItem(LEGACY_KEY)).toBeNull());
    expect(localStorage.getItem("cratesfyi_cta_dismissed")).toBe("1");
  });

  it("shows no artist-only sections regardless of stored mode", async () => {
    localStorage.setItem(LEGACY_KEY, "artist");

    renderOwnProfile();

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(
      screen.queryByRole("heading", { name: /^events$/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /list rank stats/i })
    ).not.toBeInTheDocument();
  });

  it("never requests the artist-only events feed", async () => {
    localStorage.setItem(LEGACY_KEY, "artist");

    renderOwnProfile();

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    const urls = axiosInstance.get.mock.calls.map(([u]) => u);
    expect(urls.some((u) => u.startsWith("/events"))).toBe(false);
  });

  it("still renders the fan-side Top 20 section", async () => {
    renderOwnProfile();

    // "Top 20" also appears as a stat label, so target the section heading.
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /top 20/i })
      ).toBeInTheDocument()
    );
  });
});

const artist = (id) => ({
  artist_id: id,
  artist_name: `Artist ${id}`,
  genre: "Hip Hop",
});

describe("ProfilePage — first-run onboarding", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    listFixture = [];
    axiosInstance.get.mockImplementation((url) => {
      if (url.startsWith("/profile/list"))
        return Promise.resolve({ data: { list: listFixture } });
      if (url.startsWith("/profile/suggestions")) return Promise.resolve({ data: [] });
      if (url.includes("/followers") || url.includes("/following"))
        return Promise.resolve({ data: [] });
      if (url.startsWith("/feed/user/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: {} });
    });
    axiosInstance.post.mockResolvedValue({
      data: { title: "Dusty Fingers", description: "You dig for the loop." },
    });
  });

  it("shows progress to a user short of three artists", async () => {
    renderOwnProfile([artist(1)]);

    expect(await screen.findByText("1 of 3 artists picked")).toBeInTheDocument();
  });

  it("does not show on someone else's profile", async () => {
    // renderWithProviders wraps in a bare BrowserRouter, so useParams() has
    // nothing to read and every profile looks like your own. Needs a real
    // matched route to exercise the isOwnProfile branch.
    render(
      <Provider
        store={buildMockStore({
          auth: { user: { id: 1, user_id: 1, username: "me" }, token: "t" },
          profileList: { list: [artist(1)], loading: false, error: null },
        })}
      >
        <MemoryRouter initialEntries={["/profile/2"]}>
          <Routes>
            <Route path="/profile/:userId" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(screen.queryByText(/artists picked/i)).not.toBeInTheDocument();
  });

  it("stays hidden once skipped", async () => {
    localStorage.setItem("stanbox_onboarding_dismissed", "1");

    renderOwnProfile([artist(1)]);

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(screen.queryByText(/artists picked/i)).not.toBeInTheDocument();
  });

  it("remembers a skip for next time", async () => {
    renderOwnProfile([artist(1)]);
    await screen.findByText("1 of 3 artists picked");

    await userEvent.click(screen.getByRole("button", { name: /skip/i }));

    expect(localStorage.getItem("stanbox_onboarding_dismissed")).toBe("1");
    expect(screen.queryByText(/artists picked/i)).not.toBeInTheDocument();
  });

  it("is absent for a user already past the target", async () => {
    renderOwnProfile([artist(1), artist(2), artist(3)]);

    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    expect(screen.queryByText(/artists picked/i)).not.toBeInTheDocument();
  });

  describe("another user's public personality", () => {
    const renderOtherProfile = (viewedUser) => {
      axiosInstance.get.mockImplementation((url) => {
        if (url === "/users/2/profile") return Promise.resolve({ data: viewedUser });
        if (url.startsWith("/profile/user/")) return Promise.resolve({ data: { list: [] } });
        if (url.includes("/followers") || url.includes("/following"))
          return Promise.resolve({ data: [] });
        if (url.startsWith("/feed/user/")) return Promise.resolve({ data: [] });
        return Promise.resolve({ data: {} });
      });
      return render(
        <Provider
          store={buildMockStore({
            auth: { user: { id: 1, user_id: 1, username: "me" }, token: "t" },
            profileList: { list: [], loading: false, error: null },
          })}
        >
          <MemoryRouter initialEntries={["/profile/2"]}>
            <Routes>
              <Route path="/profile/:userId" element={<ProfilePage />} />
            </Routes>
          </MemoryRouter>
        </Provider>
      );
    };

    it("renders it when they've made it public", async () => {
      // Regression: the toggle wrote music_personality_public and nothing
      // anywhere read it, so making it public changed nothing visible.
      renderOtherProfile({
        user_id: 2,
        username: "marcus",
        music_personality_title: "Dusty Fingers",
        music_personality_desc: "Digs for the loop.",
        music_personality_public: true,
      });

      expect(await screen.findByText("Dusty Fingers")).toBeInTheDocument();
      expect(screen.getByText(/marcus's music personality/i)).toBeInTheDocument();
    });

    it("offers no controls over someone else's personality", async () => {
      renderOtherProfile({
        user_id: 2,
        username: "marcus",
        music_personality_title: "Dusty Fingers",
        music_personality_desc: "Digs for the loop.",
        music_personality_public: true,
      });

      await screen.findByText("Dusty Fingers");
      expect(
        screen.queryByRole("button", { name: /regenerate/i })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("checkbox", { name: /show on my public profile/i })
      ).not.toBeInTheDocument();
    });

    it("shows nothing when they've kept it private", async () => {
      // The backend omits the fields entirely in that case.
      renderOtherProfile({ user_id: 2, username: "marcus" });

      await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
      expect(screen.queryByText(/music personality/i)).not.toBeInTheDocument();
    });
  });

  describe("taste comps", () => {
    it("stays locked until the user hits the target", async () => {
      renderOwnProfile([artist(1), artist(2)]);

      await screen.findByText("2 of 3 artists picked");
      const urls = axiosInstance.get.mock.calls.map(([u]) => u);
      expect(urls.some((u) => u.includes("related-artists"))).toBe(false);
    });

    it("unlocks at the same threshold as the personality", async () => {
      renderOwnProfile([artist(1), artist(2), artist(3)]);

      await waitFor(() => {
        const urls = axiosInstance.get.mock.calls.map(([u]) => u);
        expect(urls.some((u) => u.includes("related-artists"))).toBe(true);
      });
    });

    it("is not fetched on someone else's profile", async () => {
      render(
        <Provider
          store={buildMockStore({
            auth: { user: { id: 1, user_id: 1, username: "me" }, token: "t" },
            profileList: {
              list: [artist(1), artist(2), artist(3)],
              loading: false,
              error: null,
            },
          })}
        >
          <MemoryRouter initialEntries={["/profile/2"]}>
            <Routes>
              <Route path="/profile/:userId" element={<ProfilePage />} />
            </Routes>
          </MemoryRouter>
        </Provider>
      );

      await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
      const urls = axiosInstance.get.mock.calls.map(([u]) => u);
      expect(urls.some((u) => u.includes("related-artists"))).toBe(false);
    });
  });

  describe("auto-reveal", () => {
    it("fires the analysis when the third artist lands", async () => {
      const { store } = renderOwnProfile([artist(1), artist(2)]);
      await screen.findByText("2 of 3 artists picked");

      store.dispatch({
        type: "profileList/setProfileListSuccess",
        payload: [artist(1), artist(2), artist(3)],
      });

      await waitFor(() =>
        expect(axiosInstance.post).toHaveBeenCalledWith(
          "/users/me/music-personality",
          expect.anything()
        )
      );

      // Wait on the title, not the kicker: the loading card shows the same
      // "Your Music Personality" kicker, so matching that resolves before
      // the analysis finishes and leaves a node that React then orphans
      // mid-assertion. Cost a CI failure the first time round.
      expect(await screen.findByText("Dusty Fingers")).toBeInTheDocument();

      // Exactly one personality on the page. It used to render twice — a
      // celebratory reveal at the top and a permanent card lower down —
      // which read as a rendering bug. One card now owns both jobs.
      expect(screen.getAllByText("Dusty Fingers")).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: /regenerate/i })
      ).toBeInTheDocument();
    });

    it("does not fire on mount for someone already at three", async () => {
      renderOwnProfile([artist(1), artist(2), artist(3)]);

      await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });

    it("does not overwrite a personality the user already has", async () => {
      // /users/me reports an existing personality, so crossing the target
      // again (e.g. after dropping to 2) must not silently regenerate it.
      axiosInstance.get.mockImplementation((url) => {
        if (url === "/users/me") {
          return Promise.resolve({
            data: {
              music_personality_title: "Crate Digger",
              music_personality_desc: "Existing.",
            },
          });
        }
        if (url.startsWith("/profile/list"))
          return Promise.resolve({ data: { list: listFixture } });
        return Promise.resolve({ data: [] });
      });

      const { store } = renderOwnProfile([artist(1), artist(2)]);
      await screen.findByText("2 of 3 artists picked");

      store.dispatch({
        type: "profileList/setProfileListSuccess",
        payload: [artist(1), artist(2), artist(3)],
      });

      await waitFor(() =>
        expect(screen.queryByText(/artists picked/i)).not.toBeInTheDocument()
      );
      expect(axiosInstance.post).not.toHaveBeenCalled();
    });

    it("leaves the artist added even when the analysis fails", async () => {
      axiosInstance.post.mockRejectedValue(new Error("AI down"));
      const { store } = renderOwnProfile([artist(1), artist(2)]);
      await screen.findByText("2 of 3 artists picked");

      store.dispatch({
        type: "profileList/setProfileListSuccess",
        payload: [artist(1), artist(2), artist(3)],
      });

      await waitFor(() => expect(axiosInstance.post).toHaveBeenCalled());
      // No reveal, no crash — the manual button in Section 5 remains.
      expect(screen.queryByText("Dusty Fingers")).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /top 20/i })
      ).toBeInTheDocument();
    });

    it("says Music Personality is taking a break when Gemini is down (503), and a retry clears it", async () => {
      axiosInstance.post.mockRejectedValueOnce({
        response: { status: 503, data: { message: "Music Personality is taking a break. Try again in a little while." } },
      });
      const { store } = renderOwnProfile([artist(1), artist(2)]);
      await screen.findByText("2 of 3 artists picked");

      store.dispatch({
        type: "profileList/setProfileListSuccess",
        payload: [artist(1), artist(2), artist(3)],
      });

      expect(await screen.findByRole("alert")).toHaveTextContent(/taking a break/i);

      await userEvent.click(screen.getByRole("button", { name: /analyze my taste/i }));
      expect(await screen.findByText("Dusty Fingers")).toBeInTheDocument();
      expect(screen.queryByText(/taking a break/i)).not.toBeInTheDocument();
    });

    it("shows a general message for other failures", async () => {
      axiosInstance.post.mockRejectedValueOnce({ response: { status: 500, data: { message: "Failed to analyze music personality." } } });
      const { store } = renderOwnProfile([artist(1), artist(2)]);
      await screen.findByText("2 of 3 artists picked");

      store.dispatch({
        type: "profileList/setProfileListSuccess",
        payload: [artist(1), artist(2), artist(3)],
      });

      expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't read your taste just now. Try again in a moment.");
    });
  });
});

// Story 33: report and block on the web.
describe("ProfilePage — report and block", () => {
  const stubGets = () =>
    axiosInstance.get.mockImplementation((url) => {
      if (url === "/users/2/profile") return Promise.resolve({ data: { user_id: 2, username: "troll" } });
      if (url.startsWith("/profile/user/")) return Promise.resolve({ data: { list: [] } });
      if (url.startsWith("/profile/list")) return Promise.resolve({ data: { list: [] } });
      if (url.startsWith("/profile/suggestions")) return Promise.resolve({ data: [] });
      if (url === "/moderation/report/reasons") return Promise.resolve({ data: { reasons: ["spam", "other"] } });
      if (url === "/moderation/blocks") return Promise.resolve({ data: { blocks: [] } });
      if (url.includes("/followers") || url.includes("/following")) return Promise.resolve({ data: [] });
      if (url.startsWith("/feed/user/")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: {} });
    });

  const renderAt = (path, user = { id: 1, user_id: 1, username: "me" }) =>
    render(
      <Provider
        store={buildMockStore({
          auth: { user, token: user ? "t" : null },
          profileList: { list: [], loading: false, error: null },
        })}
      >
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<div>Home page</div>} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/:userId" element={<ProfilePage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    stubGets();
    axiosInstance.post.mockResolvedValue({ data: {} });
  });

  it("reports another user as a user", async () => {
    renderAt("/profile/2");
    await userEvent.click(await screen.findByRole("button", { name: /more options for @troll/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Report user" }));
    await userEvent.click(await screen.findByLabelText("Spam"));
    await userEvent.click(screen.getByRole("button", { name: /submit report/i }));

    await waitFor(() =>
      expect(axiosInstance.post).toHaveBeenCalledWith("/moderation/report", {
        target_type: "user",
        target_id: 2,
        reason: "spam",
        detail: null,
        reported_user_id: 2,
      })
    );
  });

  it("blocks another user and leaves their profile", async () => {
    renderAt("/profile/2");
    await userEvent.click(await screen.findByRole("button", { name: /more options for @troll/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Block @troll" }));
    await userEvent.click(screen.getByRole("button", { name: "Block" }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalledWith("/moderation/block/2"));
    expect(await screen.findByText("Home page")).toBeInTheDocument();
  });

  it("offers no report or block menu when signed out", async () => {
    renderAt("/profile/2", null);
    await screen.findByText("@troll", { exact: false });
    expect(screen.queryByRole("button", { name: /more options/i })).not.toBeInTheDocument();
  });

  it("puts Blocked accounts on your own profile", async () => {
    renderAt("/profile");
    await userEvent.click(await screen.findByRole("button", { name: /blocked accounts/i }));
    expect(await screen.findByText("You haven't blocked anyone.")).toBeInTheDocument();
  });
});

describe("ProfilePage — Beef & Alliance Map", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    axiosInstance.get.mockImplementation((url) => {
      if (url.startsWith("/profile/list")) return Promise.resolve({ data: { list: [] } });
      if (url.includes("/followers") || url.includes("/following")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
  });

  it("is hidden until it's a real feature (Story 38)", async () => {
    // It read an empty table and showed the same global list to everyone.
    renderOwnProfile();

    await screen.findByText("Community");
    expect(screen.queryByText(/alliance map/i)).not.toBeInTheDocument();
    expect(axiosInstance.get).not.toHaveBeenCalledWith("/communities/relationships");
  });
});

// The Community section (user search + similar taste) used to sit under the
// activity feed. It's now a strip that comes before the profile column.
describe("ProfilePage — Community strip", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    axiosInstance.get.mockImplementation((url) => {
      if (url.startsWith("/profile/list")) return Promise.resolve({ data: { list: listFixture } });
      if (url.startsWith("/users/search")) return Promise.resolve({ data: [{ user_id: 9, username: "mojo" }] });
      if (url.includes("/followers") || url.includes("/following")) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [] });
    });
  });

  it("puts the user search before the rest of the profile on your own profile", async () => {
    renderOwnProfile([]);
    const search = await screen.findByRole("textbox", { name: "Search users" });
    const community = screen.getByRole("region", { name: "Community" });
    const header = screen.getByRole("heading", { name: /top 20/i });

    expect(community.contains(search)).toBe(true);
    expect(community.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("still finds people", async () => {
    renderOwnProfile([]);
    await userEvent.type(await screen.findByRole("textbox", { name: "Search users" }), "mo");

    expect(await screen.findByRole("link", { name: "mojo" })).toHaveAttribute("href", "/profile/9");
  });
});

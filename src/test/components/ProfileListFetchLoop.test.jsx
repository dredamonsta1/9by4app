import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { configureStore } from "@reduxjs/toolkit";
import profileListReducer from "../../redux/profileListSlice";
import FirstRunGate from "../../components/FirstRunGate/FirstRunGate";
import OnboardingNudge from "../../components/NavBar/OnboardingNudge";

// Regression: when GET /profile/list failed, the slice went back to
// loading=false with loaded still false, so FirstRunGate and OnboardingNudge
// ("fetch if not loaded and not loading") fetched again at once, forever.
// Found locally on 2026-12-14: ~4,400 requests in a few minutes and a frozen
// page. Uses the real slice and thunk; only the network is faked.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
import axiosInstance from "../../utils/axiosInstance";

const renderBoth = () =>
  render(
    <Provider
      store={configureStore({
        reducer: {
          auth: () => ({ user: { user_id: 1, username: "dre" }, token: "t" }),
          profileList: profileListReducer,
        },
      })}
    >
      <MemoryRouter initialEntries={["/"]}>
        <FirstRunGate />
        <OnboardingNudge />
      </MemoryRouter>
    </Provider>
  );

const settle = () => new Promise((r) => setTimeout(r, 300));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("profile list fetch", () => {
  it("stops after a failed fetch instead of retrying in a loop", async () => {
    axiosInstance.get.mockRejectedValue(new Error("Request failed with status code 500"));

    renderBoth();
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    await settle();

    // One request per component on first render at most; never a stream.
    expect(axiosInstance.get.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("fetches once and stops when it succeeds", async () => {
    axiosInstance.get.mockResolvedValue({ data: { list: [] } });

    renderBoth();
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalled());
    await settle();

    expect(axiosInstance.get.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

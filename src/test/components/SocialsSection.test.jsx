import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import SocialsSection from "../../components/SocialsSection/SocialsSection";
import axiosInstance from "../../utils/axiosInstance";
import { goToExternal } from "../../utils/goToExternal";

// Story 53, phase 1: the artist's "Your socials" panel. These tests check
// what reaches the API and where the browser is sent.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("../../utils/goToExternal", () => ({ goToExternal: vi.fn() }));

const answer = (data) => axiosInstance.get.mockResolvedValue({ data });
const enabledEmpty = { enabled: true, status: null, accounts: [] };

beforeEach(() => {
  vi.clearAllMocks();
  window.history.pushState({}, "", "/artist-settings");
});

describe("SocialsSection", () => {
  it("renders nothing while the feature is off", async () => {
    answer({ enabled: false, status: null, accounts: [] });
    const { container } = renderWithProviders(<SocialsSection />);
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledWith("/artists/me/socials"));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("offers to connect when nothing is connected yet", async () => {
    answer(enabledEmpty);
    renderWithProviders(<SocialsSection />);
    expect(await screen.findByRole("button", { name: /connect your socials/i })).toBeInTheDocument();
    expect(screen.getByText(/nothing is ever posted without you approving it/i)).toBeInTheDocument();
  });

  it("asks for a connect link and sends the browser to it", async () => {
    answer(enabledEmpty);
    axiosInstance.post.mockResolvedValue({
      data: { url: "https://app.onsolosocial.com/connect/abc", expires_at: "2026-12-23T20:15:00Z" },
    });
    renderWithProviders(<SocialsSection />);

    fireEvent.click(await screen.findByRole("button", { name: /connect your socials/i }));

    await waitFor(() => expect(goToExternal).toHaveBeenCalledWith("https://app.onsolosocial.com/connect/abc"));
    expect(axiosInstance.post).toHaveBeenCalledWith("/artists/me/socials/connect");
  });

  it("shows the server's message when the link can't be made", async () => {
    answer(enabledEmpty);
    axiosInstance.post.mockRejectedValue({ response: { data: { message: "Social connections are full right now. Try again later." } } });
    renderWithProviders(<SocialsSection />);

    fireEvent.click(await screen.findByRole("button", { name: /connect your socials/i }));

    expect(await screen.findByText("Social connections are full right now. Try again later.")).toBeInTheDocument();
    expect(goToExternal).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /connect your socials/i })).toBeEnabled();
  });

  it("lists connected accounts with readable platform names", async () => {
    answer({
      enabled: true,
      status: "active",
      accounts: [
        { id: 1, platform: "instagram", username: "corrymichaels" },
        { id: 2, platform: "tiktok", username: "corry" },
      ],
    });
    renderWithProviders(<SocialsSection />);

    const list = await screen.findByRole("list", { name: /connected accounts/i });
    expect(list).toHaveTextContent("Instagram@corrymichaels");
    expect(list).toHaveTextContent("TikTok@corry");
    expect(screen.getByRole("button", { name: /connect another account/i })).toBeInTheDocument();
  });

  it("says posting is paused, with no connect button, for a suspended account", async () => {
    answer({ enabled: true, status: "suspended", accounts: [{ id: 1, platform: "x", username: "c" }] });
    renderWithProviders(<SocialsSection />);
    expect(await screen.findByText(/posting is paused/i)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("confirms the return from SoloSocial and clears the param", async () => {
    window.history.pushState({}, "", "/artist-settings?solosocial_connect=done");
    answer({ enabled: true, status: "active", accounts: [{ id: 1, platform: "instagram", username: "c" }] });
    renderWithProviders(<SocialsSection />);

    expect(await screen.findByRole("status")).toHaveTextContent("Your socials are connected.");
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("offers a retry when loading fails", async () => {
    axiosInstance.get.mockRejectedValueOnce({ response: { data: { message: "Couldn't reach SoloSocial. Try again in a minute." } } });
    renderWithProviders(<SocialsSection />);

    expect(await screen.findByText("Couldn't reach SoloSocial. Try again in a minute.")).toBeInTheDocument();
    answer(enabledEmpty);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    expect(await screen.findByRole("button", { name: /connect your socials/i })).toBeInTheDocument();
  });
});

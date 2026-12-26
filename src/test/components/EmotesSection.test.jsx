import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import EmotesSection from "../../components/EmotesSection/EmotesSection";
import { normaliseCode, splitEmotes, uploadEmote } from "../../utils/emotes";
import axiosInstance from "../../utils/axiosInstance";

// Story 62b: verified artists manage their custom emotes in Artist settings.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

const png = () => new File(["x"], "fire.png", { type: "image/png" });
const signed = {
  upload_url: "https://api.cloudinary.com/v1_1/demo/image/upload",
  api_key: "k", timestamp: 1, signature: "s", folder: "emotes/12", public_id: "emote_1", allowed_formats: "png,webp,gif",
};

beforeEach(() => {
  vi.clearAllMocks();
  global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ public_id: "emotes/12/emote_1" }) }));
});
afterEach(() => {
  delete global.fetch;
});

describe("emote helpers", () => {
  it("normalises codes", () => {
    expect(normaliseCode(":Fire:")).toBe("fire");
    expect(normaliseCode("no spaces")).toBeNull();
  });

  it("splits chat text around known codes only", () => {
    const fire = { code: "fire", image_url: "f.png" };
    expect(splitEmotes("so :fire: rn :nope:", new Map([["fire", fire]]))).toEqual(["so ", { emote: fire }, " rn :nope:"]);
    expect(splitEmotes("plain", new Map())).toEqual(["plain"]);
  });

  it("uploads straight to Cloudinary without the StanBox token, then saves", async () => {
    axiosInstance.post.mockResolvedValueOnce({ data: signed }).mockResolvedValueOnce({ data: { emote_id: 3, code: "fire", image_url: "u" } });

    const created = await uploadEmote(":Fire:", png());

    expect(created.code).toBe("fire");
    const [url, opts] = global.fetch.mock.calls[0];
    expect(url).toBe(signed.upload_url);
    expect(opts.headers).toBeUndefined();
    expect(axiosInstance.post).toHaveBeenLastCalledWith("/artists/me/emotes", { code: "fire", public_id: "emotes/12/emote_1" });
  });

  it("stops before uploading a file that can't be an emote", async () => {
    await expect(uploadEmote("fire", new File(["x"], "a.jpg", { type: "image/jpeg" }))).rejects.toThrow(/PNG, WebP or GIF/);
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });
});

describe("EmotesSection", () => {
  it("lists, adds and removes emotes", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: { emotes: [{ emote_id: 1, code: "hype", image_url: "h.png" }] } });
    axiosInstance.post.mockResolvedValueOnce({ data: signed }).mockResolvedValueOnce({ data: { emote_id: 2, code: "fire", image_url: "f.png" } });
    axiosInstance.delete.mockResolvedValueOnce({});
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderWithProviders(<EmotesSection artistId={12} />);

    expect(await screen.findByText(":hype:")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/artists/12/emotes");

    fireEvent.change(screen.getByRole("textbox", { name: "Emote code" }), { target: { value: "fire" } });
    fireEvent.change(screen.getByLabelText("Emote image"), { target: { files: [png()] } });
    fireEvent.click(screen.getByRole("button", { name: "Add emote" }));
    expect(await screen.findByText(":fire:")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Remove :hype:" }));
    await waitFor(() => expect(screen.queryByText(":hype:")).not.toBeInTheDocument());
    expect(axiosInstance.delete).toHaveBeenCalledWith("/artists/me/emotes/1");
  });

  it("stops offering uploads at 10", async () => {
    const ten = Array.from({ length: 10 }, (_, i) => ({ emote_id: i + 1, code: `e${i}`, image_url: "x.png" }));
    axiosInstance.get.mockResolvedValueOnce({ data: { emotes: ten } });
    renderWithProviders(<EmotesSection artistId={12} />);
    expect(await screen.findByText(/You have 10 emotes/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add emote" })).not.toBeInTheDocument();
  });

  it("shows the server's reason when a file is refused", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: { emotes: [] } });
    axiosInstance.post
      .mockResolvedValueOnce({ data: signed })
      .mockRejectedValueOnce({ response: { data: { message: "Emotes must be roughly square." } } });
    renderWithProviders(<EmotesSection artistId={12} />);
    await screen.findByText("No emotes yet.");

    fireEvent.change(screen.getByRole("textbox", { name: "Emote code" }), { target: { value: "wide" } });
    fireEvent.change(screen.getByLabelText("Emote image"), { target: { files: [png()] } });
    fireEvent.click(screen.getByRole("button", { name: "Add emote" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Emotes must be roughly square.");
  });
});

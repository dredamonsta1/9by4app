import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import YourMusic from "../../components/YourMusic/YourMusic";
import { coverFileProblem, uploadAlbumCover } from "../../utils/albumCover";

// Album covers for artists: the upload goes signature → Cloudinary → PATCH.
// These assert what's actually sent at each step, not just the UI.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}));
vi.mock("../../utils/cloudinaryUploadWidget", () => ({
  loadCloudinaryWidgetScript: vi.fn().mockResolvedValue(undefined),
  STANBOX_WIDGET_PALETTE: {},
}));
vi.mock("react-toastify", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import axiosInstance from "../../utils/axiosInstance";
import { toast } from "react-toastify";

const ALBUM = 345;
const signed = {
  upload_url: "https://api.cloudinary.com/v1_1/demo/image/upload",
  api_key: "key123",
  timestamp: 1765700000,
  signature: "signed-abc",
  folder: `covers/12/${ALBUM}`,
  public_id: "cover_1765700000_k3j9x2",
  allowed_formats: "jpg,jpeg,png,webp",
  max_bytes: 10485760,
  min_side: 500,
};
const fullId = `covers/12/${ALBUM}/cover_1765700000_k3j9x2`;
const deliveredUrl = `https://res.cloudinary.com/demo/image/upload/c_limit,w_1500/v1765700001/${fullId}`;

const png = (name = "cover.png", size = 1024, type = "image/png") =>
  new File([new Uint8Array(size)], name, { type });

let fetchMock;

/** Wires the three steps to succeed, unless told otherwise. */
function wire({ cloudinary = { ok: true, status: 200, body: { public_id: fullId } }, patchError } = {}) {
  axiosInstance.post.mockImplementation((url) => {
    if (url === "/artists/me/cloudinary/cover-signature") return Promise.resolve({ data: signed });
    if (url === "/artists/me/albums") {
      return Promise.resolve({ data: { album: { album_id: ALBUM, album_name: "Night Bus", year: 2026, album_image_url: null } } });
    }
    return Promise.resolve({ data: {} });
  });
  axiosInstance.patch.mockImplementation((url, body) =>
    patchError
      ? Promise.reject({ response: { data: { message: patchError } } })
      : Promise.resolve({
          data: {
            album_id: ALBUM,
            album_image_url: body.public_id ? deliveredUrl : body.album_image_url,
            album_image_public_id: body.public_id ?? null,
          },
        })
  );
  fetchMock.mockResolvedValue({
    ok: cloudinary.ok,
    status: cloudinary.status,
    json: () => Promise.resolve(cloudinary.body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  axiosInstance.get.mockResolvedValue({ data: { albums: [] } });
  wire();
});

afterEach(() => vi.unstubAllGlobals());

describe("uploadAlbumCover", () => {
  it("signs, uploads to Cloudinary, then saves the public id Cloudinary returned", async () => {
    const file = png();
    const result = await uploadAlbumCover(ALBUM, file);

    expect(axiosInstance.post).toHaveBeenCalledWith("/artists/me/cloudinary/cover-signature", { album_id: ALBUM });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(signed.upload_url);
    expect(init.method).toBe("POST");
    const form = init.body;
    expect(form.get("file")).toBe(file);
    for (const key of ["api_key", "timestamp", "signature", "folder", "public_id", "allowed_formats"]) {
      expect(form.get(key), key).toBe(String(signed[key]));
    }
    // Never our login token on a request to another site.
    expect(init.headers?.Authorization).toBeUndefined();
    expect(form.get("Authorization")).toBeNull();

    expect(axiosInstance.patch).toHaveBeenCalledWith(`/artists/me/albums/${ALBUM}/cover`, { public_id: fullId });
    expect(result.album_image_url).toBe(deliveredUrl);
  });

  it.each([
    ["a GIF", png("c.gif", 100, "image/gif"), /JPG, PNG or WebP/],
    ["a PDF", png("c.pdf", 100, "application/pdf"), /JPG, PNG or WebP/],
    ["over 10 MB", png("c.png", 10 * 1024 * 1024 + 1), /10 MB/],
  ])("refuses %s before sending anything", async (_label, file, message) => {
    await expect(uploadAlbumCover(ALBUM, file)).rejects.toThrow(message);
    expect(axiosInstance.post).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts JPG, PNG and WebP", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(coverFileProblem(png("c", 10, type))).toBeNull();
    }
  });

  it("doesn't save anything when Cloudinary refuses the file", async () => {
    wire({ cloudinary: { ok: false, status: 400, body: { error: { message: "Invalid image file" } } } });
    await expect(uploadAlbumCover(ALBUM, png())).rejects.toThrow("The image was refused: Invalid image file");
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("doesn't save anything when the upload can't connect", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(uploadAlbumCover(ALBUM, png())).rejects.toThrow(/didn't go through/);
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("passes on the server's reason when it rejects the upload", async () => {
    wire({ patchError: "The cover must be at least 500×500 pixels." });
    await expect(uploadAlbumCover(ALBUM, png())).rejects.toThrow("The cover must be at least 500×500 pixels.");
  });
});

describe("cover on an existing album", () => {
  beforeEach(() => {
    axiosInstance.get.mockResolvedValue({
      data: { albums: [{ album_id: ALBUM, album_name: "Night Bus", year: 2026, album_image_url: null }] },
    });
  });

  it("uploads a picked file and shows the new cover", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    const input = await screen.findByLabelText("Cover image for Night Bus");

    await user.upload(input, png());

    await waitFor(() =>
      expect(screen.getByAltText("Night Bus cover")).toHaveAttribute("src", deliveredUrl)
    );
    expect(axiosInstance.patch).toHaveBeenCalledWith(`/artists/me/albums/${ALBUM}/cover`, { public_id: fullId });
    expect(toast.success).toHaveBeenCalledWith("Cover updated.");
  });

  it("shows why an upload failed and keeps the old cover", async () => {
    wire({ patchError: "The cover must be 10 MB or smaller." });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    const input = await screen.findByLabelText("Cover image for Night Bus");

    await user.upload(input, png());

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("The cover must be 10 MB or smaller."));
    expect(screen.getByAltText("Night Bus has no cover")).toBeInTheDocument();
  });

  it("sets a cover from a link", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await user.click(await screen.findByRole("button", { name: "Use a link" }));
    await user.type(screen.getByLabelText("Cover image link for Night Bus"), "https://img.example.com/nb.jpg");
    await user.click(screen.getByRole("button", { name: "Save link" }));

    await waitFor(() =>
      expect(axiosInstance.patch).toHaveBeenCalledWith(`/artists/me/albums/${ALBUM}/cover`, {
        album_image_url: "https://img.example.com/nb.jpg",
      })
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a non-https link without calling the server", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await user.click(await screen.findByRole("button", { name: "Use a link" }));
    await user.type(screen.getByLabelText("Cover image link for Night Bus"), "http://img.example.com/nb.jpg");
    await user.click(screen.getByRole("button", { name: "Save link" }));

    expect(toast.error).toHaveBeenCalledWith("Use an https:// link to an image.");
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("removes a cover", async () => {
    axiosInstance.get.mockResolvedValue({
      data: { albums: [{ album_id: ALBUM, album_name: "Night Bus", year: 2026, album_image_url: deliveredUrl }] },
    });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await user.click(await screen.findByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(axiosInstance.patch).toHaveBeenCalledWith(`/artists/me/albums/${ALBUM}/cover`, { album_image_url: null })
    );
    await waitFor(() => expect(screen.getByAltText("Night Bus has no cover")).toBeInTheDocument());
  });
});

describe("cover in the new-release form", () => {
  const openAndName = async (user) => {
    await user.click(await screen.findByRole("button", { name: /add new release/i }));
    await user.type(screen.getByLabelText(/album name/i), "Night Bus");
  };

  it("creates the album first, then uploads the cover to it", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    await user.upload(screen.getByLabelText(/^cover image \(optional\)/i), png());
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() => expect(axiosInstance.patch).toHaveBeenCalled());
    const posts = axiosInstance.post.mock.calls.map(([url]) => url);
    expect(posts).toEqual(["/artists/me/albums", "/artists/me/cloudinary/cover-signature"]);
    // The upload is the cover, so no link is sent with the album.
    expect(axiosInstance.post.mock.calls[0][1].album_image_url).toBeNull();
    expect(axiosInstance.post.mock.calls[1][1]).toEqual({ album_id: ALBUM });
    expect(axiosInstance.patch).toHaveBeenCalledWith(`/artists/me/albums/${ALBUM}/cover`, { public_id: fullId });
    await waitFor(() =>
      expect(screen.getByAltText("Night Bus cover")).toHaveAttribute("src", deliveredUrl)
    );
  });

  it("refuses a bad file before creating anything", async () => {
    const user = userEvent.setup({ delay: null, applyAccept: false });
    render(<YourMusic />);
    await openAndName(user);
    await user.upload(screen.getByLabelText(/^cover image \(optional\)/i), png("c.gif", 100, "image/gif"));
    await user.click(screen.getByRole("button", { name: /^create /i }));

    expect(toast.error).toHaveBeenCalledWith("The cover must be a JPG, PNG or WebP image.");
    expect(axiosInstance.post).not.toHaveBeenCalled();
  });

  it("keeps the new album when its cover fails, and says how to retry", async () => {
    wire({ cloudinary: { ok: false, status: 400, body: { error: { message: "Invalid image file" } } } });
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    await user.upload(screen.getByLabelText(/^cover image \(optional\)/i), png());
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        '"Night Bus" was added, but the cover didn\'t upload: The image was refused: Invalid image file Try again from the album below.'
      )
    );
    expect(await screen.findByAltText("Night Bus has no cover")).toBeInTheDocument();
    expect(axiosInstance.patch).not.toHaveBeenCalled();
  });

  it("still sends a pasted link when no file is picked", async () => {
    const user = userEvent.setup({ delay: null });
    render(<YourMusic />);
    await openAndName(user);
    await user.type(screen.getByLabelText(/or a cover image link/i), "https://img.example.com/nb.jpg");
    await user.click(screen.getByRole("button", { name: /^create /i }));

    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalled());
    expect(axiosInstance.post.mock.calls[0][1].album_image_url).toBe("https://img.example.com/nb.jpg");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

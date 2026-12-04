import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import ModerationQueue from "../../components/Admin/ModerationQueue";
import axiosInstance from "../../utils/axiosInstance";

// Flagged photo captions reach the admin queue (nineByFourApi #175). Text
// and photo posts are numbered separately, so every action has to say which
// kind it means, or approving photo 41 would approve text post 41.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), patch: vi.fn() },
}));

const textPost = {
  post_id: 41, post_type: "text", content: "a flagged text post", image_url: null,
  moderation_reason: "harassment", created_at: "2026-12-03T10:00:00.000Z", username: "texter", user_id: 5,
};
const photoPost = {
  post_id: 41, post_type: "image", content: "a flagged caption",
  image_url: "https://res.cloudinary.com/dbk7rsubk/image/upload/v1/9by4/images/p.jpg",
  moderation_reason: "spam", created_at: "2026-12-03T11:00:00.000Z", username: "snapper", user_id: 6,
};

const renderQueue = async (rows = [photoPost, textPost], props = {}) => {
  axiosInstance.get.mockResolvedValue({ data: rows });
  renderWithProviders(<ModerationQueue {...props} />);
  await screen.findByText(/flagged post/);
};

beforeEach(() => {
  vi.clearAllMocks();
  axiosInstance.patch.mockResolvedValue({ data: {} });
});

describe("ModerationQueue", () => {
  it("asks for flagged photos along with text posts", async () => {
    await renderQueue();
    expect(axiosInstance.get).toHaveBeenCalledWith("/admin/moderation-queue", { params: { include: "image" } });
  });

  it("shows a flagged photo with its caption, a Photo tag and the reason", async () => {
    await renderQueue();

    const img = screen.getByAltText("Photo posted by snapper");
    expect(img).toHaveAttribute("src", photoPost.image_url);
    expect(screen.getByText("Photo")).toBeInTheDocument();
    expect(screen.getByText("a flagged caption")).toBeInTheDocument();
    expect(screen.getByText("spam")).toBeInTheDocument();
    expect(screen.getByText("2 flagged posts")).toBeInTheDocument();
  });

  it("removes a photo as an image post, leaving the text post with the same id", async () => {
    await renderQueue();

    const photoCard = screen.getByAltText("Photo posted by snapper").closest("div");
    fireEvent.click(photoCard.querySelectorAll("button")[1]);

    await waitFor(() =>
      expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/moderation-queue/41", { action: "remove", post_type: "image" })
    );
    await waitFor(() => expect(screen.queryByAltText("Photo posted by snapper")).not.toBeInTheDocument());
    expect(screen.getByText("a flagged text post")).toBeInTheDocument();
    expect(screen.getByText("1 flagged post")).toBeInTheDocument();
  });

  it("approves a text post as text", async () => {
    await renderQueue([textPost]);

    fireEvent.click(screen.getByRole("button", { name: "Approve" }));

    await waitFor(() =>
      expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/moderation-queue/41", { action: "approve", post_type: "text" })
    );
  });

  it("treats rows without a post_type (an older API) as text", async () => {
    const { post_type, ...legacy } = textPost;
    await renderQueue([legacy]);

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() =>
      expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/moderation-queue/41", { action: "remove", post_type: "text" })
    );
    expect(screen.queryByText("Photo")).not.toBeInTheDocument();
  });

  it("keeps the post when the action fails", async () => {
    axiosInstance.patch.mockRejectedValue(new Error("500"));
    await renderQueue([photoPost]);

    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    await waitFor(() => expect(screen.getByRole("button", { name: "Remove" })).not.toBeDisabled());
    expect(screen.getByAltText("Photo posted by snapper")).toBeInTheDocument();
  });

  it("shows the empty state", async () => {
    axiosInstance.get.mockResolvedValue({ data: [] });
    renderWithProviders(<ModerationQueue />);
    expect(await screen.findByText("No flagged posts — all clear.")).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, act, within } from "@testing-library/react";
import { renderWithProviders } from "../utils";

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

import axiosInstance from "../../utils/axiosInstance";
import TriviaCard from "../../components/Trivia/TriviaCard";
import TriviaReview from "../../components/Admin/TriviaReview";

const question = {
  id: 7, live_date: "2026-12-30", kind: "which_first",
  prompt: "Which of these Nas albums came out first?",
  choices: ["Life Is Good", "Illmatic", "Stillmatic", "It Was Written"],
};
const result = (extra = {}) => ({
  choice_index: 1, correct: true, answer_index: 1,
  explanation: "Illmatic (1994), It Was Written (1996), Stillmatic (2001), Life Is Good (2012).",
  distribution: { counts: [1, 3, 0, 0], total: 4 },
  ...extra,
});
const today = (extra = {}) => ({ question, answered: null, stats: null, closes_at: "2026-12-31T05:00:00Z", ...extra });

beforeEach(() => vi.clearAllMocks());

describe("TriviaCard", () => {
  it("shows the question with four choices", async () => {
    axiosInstance.get.mockResolvedValue({ data: today() });
    renderWithProviders(<TriviaCard isLoggedIn={false} />);
    expect(await screen.findByText(question.prompt)).toBeInTheDocument();
    for (const c of question.choices) expect(screen.getByRole("button", { name: c })).toBeInTheDocument();
  });

  it("answers with one tap, then shrinks to the result and streak", async () => {
    axiosInstance.get.mockResolvedValue({ data: today({ stats: { streak: 2, best_streak: 2, answered: 2, correct: 1 } }) });
    axiosInstance.post.mockResolvedValue({ data: { ...result(), stats: { streak: 3, best_streak: 3, answered: 3, correct: 2 } } });
    renderWithProviders(<TriviaCard isLoggedIn />);
    const btn = await screen.findByRole("button", { name: "Illmatic" });
    await act(async () => fireEvent.click(btn));
    expect(axiosInstance.post).toHaveBeenCalledWith("/trivia/today/answer", { question_id: 7, choice_index: 1 });
    expect(screen.getByText("✓ Right")).toBeInTheDocument();
    expect(screen.getByText("🔥 3-day streak")).toBeInTheDocument();
    expect(screen.getByText(/Illmatic \(1994\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stillmatic" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("How 4 fans answered"));
    const bars = screen.getByRole("list");
    expect(within(bars).getByText("75%")).toBeInTheDocument();
    expect(within(bars).getByText(/Illmatic \(you\)/)).toBeInTheDocument();
  });

  it("names the right answer when you miss, and invites a guest to sign up", async () => {
    axiosInstance.get.mockResolvedValue({ data: today() });
    axiosInstance.post.mockResolvedValue({ data: { ...result({ choice_index: 0, correct: false }), stats: null } });
    renderWithProviders(<TriviaCard isLoggedIn={false} />);
    const btn = await screen.findByRole("button", { name: "Life Is Good" });
    await act(async () => fireEvent.click(btn));
    expect(screen.getByText("✗ It was Illmatic")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign up to keep a streak" })).toHaveAttribute("href", "/signup");
  });

  it("shows your earlier answer instead of the choices", async () => {
    axiosInstance.get.mockResolvedValue({ data: today({ answered: result(), stats: { streak: 1, best_streak: 1, answered: 1, correct: 1 } }) });
    renderWithProviders(<TriviaCard isLoggedIn />);
    expect(await screen.findByText("✓ Right")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Illmatic" })).not.toBeInTheDocument();
  });

  it("treats a 409 (answered on another device) as the result", async () => {
    axiosInstance.get.mockResolvedValue({ data: today() });
    axiosInstance.post.mockRejectedValue({ response: { status: 409, data: { message: "You already answered today.", ...result() } } });
    renderWithProviders(<TriviaCard isLoggedIn />);
    const btn = await screen.findByRole("button", { name: "Stillmatic" });
    await act(async () => fireEvent.click(btn));
    expect(screen.getByText("✓ Right")).toBeInTheDocument();
  });

  it("keeps the choices and shows an error when saving fails", async () => {
    axiosInstance.get.mockResolvedValue({ data: today() });
    axiosInstance.post.mockRejectedValue({ response: { status: 500, data: {} } });
    renderWithProviders(<TriviaCard isLoggedIn />);
    const btn = await screen.findByRole("button", { name: "Stillmatic" });
    await act(async () => fireEvent.click(btn));
    expect(screen.getByText(/Couldn't save your answer/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stillmatic" })).toBeEnabled();
  });

  it("shows nothing with no question today, or when the API fails", async () => {
    axiosInstance.get.mockResolvedValue({ data: today({ question: null }) });
    const { container, unmount } = renderWithProviders(<TriviaCard isLoggedIn />);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
    unmount();
    axiosInstance.get.mockRejectedValue(new Error("down"));
    const again = renderWithProviders(<TriviaCard isLoggedIn />);
    await act(async () => {});
    expect(again.container).toBeEmptyDOMElement();
  });
});

describe("Admin: Daily Trivia", () => {
  const admin = (q = {}) => ({
    id: 7, live_date: "2026-12-30", kind: "which_first", prompt: question.prompt, choices: question.choices,
    answer_index: 1, explanation: "Illmatic (1994).", status: "pending", answer_count: 0, correct_count: 0, ...q,
  });
  const review = (questions, auto = false) => ({ today: "2026-12-30", auto_approve: auto, questions });

  it("lists the week with the answer marked, and approves one", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin(), admin({ id: 8, live_date: "2026-12-31", status: "approved" })]) });
    axiosInstance.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<TriviaReview />);
    const today = await screen.findByRole("article", { name: "Trivia for 2026-12-30" });
    expect(within(today).getByText(/Wed, Dec 30 · today/)).toBeInTheDocument();
    expect(within(today).getByText("Waiting for approval")).toBeInTheDocument();
    expect(within(today).getByText("✔ Illmatic")).toBeInTheDocument();
    await act(async () => fireEvent.click(within(today).getByRole("button", { name: "Approve" })));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/trivia/admin/questions/7", { status: "approved" });
  });

  it("approves every pending question at once", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin(), admin({ id: 8, live_date: "2026-12-31" })]) });
    axiosInstance.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<TriviaReview />);
    const btn = await screen.findByRole("button", { name: "Approve all 2 pending" });
    await act(async () => fireEvent.click(btn));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/trivia/admin/questions/7", { status: "approved" });
    expect(axiosInstance.patch).toHaveBeenCalledWith("/trivia/admin/questions/8", { status: "approved" });
  });

  it("edits the wording, choices and answer", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin()]) });
    axiosInstance.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<TriviaReview />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Question"), { target: { value: "Which Nas album was first?" } });
    fireEvent.change(screen.getByLabelText("Choice 3"), { target: { value: "God's Son" } });
    fireEvent.click(screen.getByLabelText("Choice 2 is right"));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/trivia/admin/questions/7", {
      prompt: "Which Nas album was first?",
      explanation: "Illmatic (1994).",
      choices: ["Life Is Good", "Illmatic", "God's Son", "It Was Written"],
      answer_index: 1,
    });
  });

  it("locks the choices and hides swap once people have answered", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin({ status: "approved", answer_count: 4, correct_count: 3 })]) });
    renderWithProviders(<TriviaReview />);
    expect(await screen.findByText("4 answered · 75% right")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Swap for another" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Choice 1")).toBeDisabled();
  });

  it("asks twice before swapping, and turns on auto-approve", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin()]) });
    axiosInstance.post.mockResolvedValue({ data: {} });
    axiosInstance.patch.mockResolvedValue({ data: {} });
    renderWithProviders(<TriviaReview />);
    fireEvent.click(await screen.findByRole("button", { name: "Swap for another" }));
    expect(axiosInstance.post).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm swap" })));
    expect(axiosInstance.post).toHaveBeenCalledWith("/trivia/admin/questions/7/swap");
    await act(async () => fireEvent.click(screen.getByLabelText("Approve new questions automatically")));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/admin/settings", { trivia_auto_approve: "true" });
  });

  it("shows the server's refusal", async () => {
    axiosInstance.get.mockResolvedValue({ data: review([admin()]) });
    axiosInstance.post.mockRejectedValue({ response: { data: { message: "People have answered this one, so it can't be swapped." } } });
    renderWithProviders(<TriviaReview />);
    fireEvent.click(await screen.findByRole("button", { name: "Swap for another" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm swap" })));
    expect(await screen.findByText(/can't be swapped/)).toBeInTheDocument();
  });
});

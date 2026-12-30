import axiosInstance from "./axiosInstance";

// Daily artist trivia (nineByFourApi #213): one four-choice question a day,
// live from midnight New York time, answered once. Signed-in fans build a
// streak; guests can answer, but nothing is kept.

export const fetchTriviaToday = async () => (await axiosInstance.get("/trivia/today")).data;

/** The result. A second answer comes back as 409 carrying the first; treat it the same. */
export const answerTrivia = async (questionId, choiceIndex) => {
  try {
    return (await axiosInstance.post("/trivia/today/answer", { question_id: questionId, choice_index: choiceIndex })).data;
  } catch (err) {
    if (err.response?.status === 409 && err.response.data?.answer_index !== undefined) return err.response.data;
    throw err;
  }
};

export const fetchTriviaStats = async (userId) => (await axiosInstance.get(`/trivia/users/${userId}/stats`)).data;

// ---- Admin ----
export const fetchTriviaReview = async () => (await axiosInstance.get("/trivia/admin/questions")).data;
export const updateTriviaQuestion = async (id, changes) =>
  (await axiosInstance.patch(`/trivia/admin/questions/${id}`, changes)).data;
export const swapTriviaQuestion = async (id) => (await axiosInstance.post(`/trivia/admin/questions/${id}/swap`)).data;
export const generateTrivia = async () => (await axiosInstance.post("/trivia/admin/generate")).data;
export const setTriviaAutoApprove = (on) =>
  axiosInstance.patch("/admin/settings", { trivia_auto_approve: on ? "true" : "false" });

export const percent = (n, total) => (total > 0 ? Math.round((n / total) * 100) : 0);

/** "Tue, Dec 30" for a YYYY-MM-DD date (read as a calendar day, not a time). */
export const formatTriviaDate = (date) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });

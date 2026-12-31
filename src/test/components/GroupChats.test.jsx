import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../../store/authSlice";
import messagesReducer from "../../redux/messagesSlice";
import MessagesPanel from "../../components/Messages/MessagesPanel";
import GroupDetails from "../../components/Messages/GroupDetails";
import { memberLine, previewLine } from "../../utils/groupsApi";

// Group chats (nineByFourApi #216). The server is faked at axios, so these
// check the requests that actually go out.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
// The direct-message poller isn't what's under test.
vi.mock("../../services/messageService", () => ({
  default: { startListening: vi.fn(), stopAll: vi.fn(), startConversationPolling: vi.fn(), stopConversationPolling: vi.fn() },
}));
import axiosInstance from "../../utils/axiosInstance";

const ME = 4;
const group = {
  id: 6, name: "Late night", owner_id: ME, muted: false, member_count: 3,
  preview_members: [{ user_id: 5, username: "fantwo" }, { user_id: 6, username: "StanBox" }],
  last_message: "run this back", last_kind: "text", last_message_at: new Date().toISOString(),
  last_sender_username: "fantwo", unread_count: 2,
};
const messages = [
  { id: 1, kind: "system", content: "fanone started the group", sender_id: ME, created_at: new Date().toISOString() },
  { id: 2, kind: "text", content: "who up?", sender_id: 5, sender_username: "fantwo", created_at: new Date().toISOString() },
  {
    id: 3, kind: "text", content: "run this back", sender_id: 5, sender_username: "fantwo", created_at: new Date().toISOString(),
    share_type: "album", share_id: 1, share: { title: "Load It Up Vol 01", subtitle: "03 Greedo", image_url: null, artist_id: 1 },
  },
];
const detail = {
  id: 6, name: "Late night", owner_id: ME, muted: false,
  members: [{ user_id: ME, username: "fanone" }, { user_id: 5, username: "fantwo" }, { user_id: 6, username: "StanBox" }],
};

const wire = ({ groups = [group], following = [], followers = [] } = {}) => {
  axiosInstance.get.mockImplementation((url) => {
    if (url === "/groups") return Promise.resolve({ data: { groups } });
    if (url === "/groups/6/messages") return Promise.resolve({ data: { messages, has_more: false } });
    if (url === "/groups/6") return Promise.resolve({ data: detail });
    if (url === `/users/${ME}/following`) return Promise.resolve({ data: following });
    if (url === `/users/${ME}/followers`) return Promise.resolve({ data: followers });
    if (url === "/artists") return Promise.resolve({ data: { artists: [{ artist_id: 1, artist_name: "03 Greedo", image_url: null }] } });
    if (url === "/artists/1") {
      return Promise.resolve({ data: { artist: { artist_id: 1, albums: [{ album_id: 12, album_name: "Netflix & Deal", year: 2019 }] } } });
    }
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  axiosInstance.post.mockImplementation((url, body) => {
    if (url === "/groups/6/read") return Promise.resolve({ data: { unread_count: 0 } });
    if (url === "/groups/6/messages") {
      const share = body.share_type === "album"
        ? { title: "Netflix & Deal", subtitle: "03 Greedo", image_url: null, artist_id: 1 }
        : body.share_type === "artist" ? { title: "03 Greedo", subtitle: null, image_url: null, artist_id: 1 } : null;
      return Promise.resolve({ data: { id: 9, kind: "text", content: body.content, sender_id: ME, sender_username: "fanone", created_at: new Date().toISOString(), share } });
    }
    if (url === "/groups") return Promise.resolve({ data: { ...detail, id: 7, name: body.name } });
    return Promise.reject(new Error(`unexpected POST ${url}`));
  });
};

const renderPanel = () => {
  const store = configureStore({
    reducer: { auth: authReducer, messages: messagesReducer },
    preloadedState: { auth: { user: { id: ME, username: "fanone" }, token: "t", isAuthenticated: true } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <MessagesPanel />
      </MemoryRouter>
    </Provider>
  );
};

const openGroups = async (user) => user.click(await screen.findByRole("tab", { name: /Groups \(2\)/ }));

beforeEach(() => vi.clearAllMocks());

describe("Messages panel groups", () => {
  it("counts group unread in the header badge and the Groups tab", async () => {
    wire();
    renderPanel();
    expect(await screen.findByRole("tab", { name: "Groups (2)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Messages\s*2/ })).toBeInTheDocument();
  });

  it("lists groups with the last message and who's in them", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    const row = await screen.findByRole("button", { name: "Late night, 2 unread" });
    expect(within(row).getByText("fantwo: run this back")).toBeInTheDocument();
    expect(within(row).getByText("fantwo and StanBox")).toBeInTheDocument();
  });

  it("opens a chat: names senders, shows system lines and album cards, marks it read", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    await user.click(await screen.findByRole("button", { name: /Late night/ }));
    expect(await screen.findByText("who up?")).toBeInTheDocument();
    expect(screen.getByText("fanone started the group")).toBeInTheDocument();
    expect(screen.getAllByText("fantwo")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Load It Up Vol 01/ })).toHaveAttribute("href", "/artist/1");
    await waitFor(() => expect(axiosInstance.post).toHaveBeenCalledWith("/groups/6/read"));
  });

  it("sends a message and shows it", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    await user.click(await screen.findByRole("button", { name: /Late night/ }));
    await screen.findByText("who up?");
    await user.type(screen.getByPlaceholderText("Type a message..."), "pulling up{Enter}");
    expect(axiosInstance.post).toHaveBeenCalledWith("/groups/6/messages", { content: "pulling up" });
    expect(await screen.findByText("pulling up")).toBeInTheDocument();
  });

  it("shares an album: search an artist, pick the album, send it as a card", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    await user.click(await screen.findByRole("button", { name: /Late night/ }));
    await screen.findByText("who up?");
    await user.click(screen.getByRole("button", { name: "Share music" }));
    await user.type(screen.getByLabelText("Search artists to share"), "greedo");
    await user.click(await screen.findByRole("button", { name: "03 Greedo" }));
    expect(axiosInstance.get).toHaveBeenCalledWith("/artists", { params: { search: "greedo", limit: 8 } });
    await user.click(await screen.findByRole("button", { name: /Netflix & Deal/ }));
    expect(axiosInstance.post).toHaveBeenCalledWith("/groups/6/messages", { content: "", share_type: "album", share_id: 12 });
    // The picker closes and the card is in the chat.
    expect(await screen.findByRole("link", { name: /Netflix & Deal/ })).toHaveAttribute("href", "/artist/1");
    expect(screen.queryByRole("dialog", { name: "Share music" })).not.toBeInTheDocument();
  });

  it("shares the artist itself", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    await user.click(await screen.findByRole("button", { name: /Late night/ }));
    await screen.findByText("who up?");
    await user.click(screen.getByRole("button", { name: "Share music" }));
    await user.type(screen.getByLabelText("Search artists to share"), "greedo");
    await user.click(await screen.findByRole("button", { name: "03 Greedo" }));
    await user.click(await screen.findByRole("button", { name: "Share 03 Greedo" }));
    expect(axiosInstance.post).toHaveBeenCalledWith("/groups/6/messages", { content: "", share_type: "artist", share_id: 1 });
  });

  it("doesn't search on one letter", async () => {
    wire();
    const user = userEvent.setup();
    renderPanel();
    await openGroups(user);
    await user.click(await screen.findByRole("button", { name: /Late night/ }));
    await screen.findByText("who up?");
    await user.click(screen.getByRole("button", { name: "Share music" }));
    await user.type(screen.getByLabelText("Search artists to share"), "g");
    await new Promise((r) => setTimeout(r, 400));
    expect(axiosInstance.get).not.toHaveBeenCalledWith("/artists", expect.anything());
  });

  it("starts a group with a name and people you follow who follow you back", async () => {
    wire({
      groups: [],
      following: [{ user_id: 5, username: "fantwo" }, { user_id: 8, username: "oneway" }],
      followers: [{ user_id: 5, username: "fantwo" }],
    });
    const user = userEvent.setup();
    renderPanel();
    await user.click(await screen.findByRole("tab", { name: "Groups" }));
    await user.click(screen.getByRole("button", { name: "+ New group" }));
    const start = screen.getByRole("button", { name: "Start group" });
    expect(start).toBeDisabled();
    // Only the mutual follow is offered.
    expect(await screen.findByRole("checkbox", { name: /fantwo/ })).toBeInTheDocument();
    expect(screen.queryByText("oneway")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Group name"), "Studio session");
    await user.click(screen.getByRole("checkbox", { name: /fantwo/ }));
    await user.click(start);
    expect(axiosInstance.post).toHaveBeenCalledWith("/groups", { name: "Studio session", user_ids: [5] });
  });

  it("shows the server's reason when a group can't be started", async () => {
    wire({ groups: [], following: [{ user_id: 5, username: "fantwo" }], followers: [{ user_id: 5, username: "fantwo" }] });
    axiosInstance.post.mockRejectedValue({ response: { data: { message: "You can only add people you follow who follow you back." } } });
    const user = userEvent.setup();
    renderPanel();
    await user.click(await screen.findByRole("tab", { name: "Groups" }));
    await user.click(screen.getByRole("button", { name: "+ New group" }));
    await user.type(screen.getByLabelText("Group name"), "x");
    await user.click(await screen.findByRole("checkbox", { name: /fantwo/ }));
    await user.click(screen.getByRole("button", { name: "Start group" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("follow you back");
  });
});

describe("GroupDetails", () => {
  const renderDetails = (props = {}) =>
    render(
      <GroupDetails groupId={6} userId={ME} onBack={vi.fn()} onChanged={vi.fn()} onLeft={vi.fn()} {...props} />
    );

  it("lets the owner rename and remove people", async () => {
    wire();
    axiosInstance.patch.mockResolvedValue({ data: { ...detail, name: "Late night listening" } });
    axiosInstance.delete.mockResolvedValue({ data: { left: false, group_deleted: false } });
    const user = userEvent.setup();
    renderDetails();
    const name = await screen.findByLabelText("Group name");
    await user.clear(name);
    await user.type(name, "Late night listening");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/groups/6", { name: "Late night listening" });
    await user.click(screen.getAllByRole("button", { name: "Remove" })[0]);
    expect(axiosInstance.delete).toHaveBeenCalledWith("/groups/6/members/5");
  });

  it("shows members only, with no owner controls, to everyone else", async () => {
    wire();
    axiosInstance.get.mockImplementation((url) =>
      url === "/groups/6" ? Promise.resolve({ data: { ...detail, owner_id: 5 } }) : Promise.reject(new Error(url))
    );
    renderDetails();
    expect(await screen.findByRole("heading", { name: "Late night" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Group name")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Add people" })).not.toBeInTheDocument();
  });

  it("mutes, and leaves only on the second click", async () => {
    wire();
    axiosInstance.patch.mockResolvedValue({ data: { muted: true } });
    axiosInstance.delete.mockResolvedValue({ data: { left: true, group_deleted: false } });
    const onLeft = vi.fn();
    const user = userEvent.setup();
    renderDetails({ onLeft });
    await user.click(await screen.findByRole("button", { name: "Mute notifications" }));
    expect(axiosInstance.patch).toHaveBeenCalledWith("/groups/6/mute", { muted: true });
    expect(await screen.findByRole("button", { name: "Unmute notifications" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Leave group" }));
    expect(axiosInstance.delete).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Click again to leave" }));
    expect(axiosInstance.delete).toHaveBeenCalledWith("/groups/6/members/4");
    expect(onLeft).toHaveBeenCalled();
  });
});

describe("group list lines", () => {
  it("names members and the last message", () => {
    expect(memberLine(group)).toBe("fantwo and StanBox");
    expect(memberLine({ ...group, member_count: 6 })).toBe("fantwo, StanBox and 3 others");
    expect(memberLine({ member_count: 1, preview_members: null })).toBe("Just you");
    expect(previewLine(group)).toBe("fantwo: run this back");
    expect(previewLine({ last_kind: "system", last_message: "fanone left" })).toBe("fanone left");
    expect(previewLine({ last_kind: "text", last_message: "", last_sender_username: "a" })).toBe("a: shared something");
    expect(previewLine({ last_kind: null })).toBe("No messages yet");
  });
});

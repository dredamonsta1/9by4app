import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../utils";
import { dateRange, formatEventDate } from "../../utils/eventDates";
import EventCard from "../../components/Events/EventCard";
import NearbyEvents from "../../components/Events/NearbyEvents";
import EventCreator from "../../components/EventCreator/EventCreator";
import Events from "../../components/Events/Events";
import axiosInstance from "../../utils/axiosInstance";

// Story 63: events near me, the host's address choice, RSVPs and tour dates.

vi.mock("../../utils/axiosInstance", () => ({
  default: { get: vi.fn(), post: vi.fn(), delete: vi.fn(), patch: vi.fn() },
}));
// Leaflet needs a real browser; the map gets its own check in the browser.
vi.mock("../../components/Events/EventsMap", () => ({
  default: ({ events }) => <div data-testid="events-map">{events.length} on the map</div>,
}));

const event = (extra = {}) => ({
  event_id: 7,
  user_id: 5,
  username: "host",
  title: "Rooftop session",
  event_date: "2027-01-15",
  event_time: "21:00:00",
  venue: "The Roof",
  city: "Brooklyn, NY",
  address: "12 Main St",
  address_visibility: "public",
  address_visible: true,
  source: "stanbox",
  my_rsvp: null,
  is_mine: false,
  ticket_url: null,
  ...extra,
});

const fan = { id: 9, role: "user" };

beforeEach(() => vi.clearAllMocks());

describe("dateRange", () => {
  it("is today for tonight, in the viewer's own time zone", () => {
    expect(dateRange("tonight", new Date(2027, 0, 13, 23, 30))).toEqual({ from: "2027-01-13", to: "2027-01-13" });
  });

  it("is Friday to Sunday for this weekend, or from today on a weekend day", () => {
    expect(dateRange("weekend", new Date(2027, 0, 13))).toEqual({ from: "2027-01-15", to: "2027-01-17" }); // a Wednesday
    expect(dateRange("weekend", new Date(2027, 0, 16))).toEqual({ from: "2027-01-16", to: "2027-01-17" }); // Saturday
    expect(dateRange("weekend", new Date(2027, 0, 17))).toEqual({ from: "2027-01-17", to: "2027-01-17" }); // Sunday
  });

  it("is open for any day", () => {
    expect(dateRange("any")).toEqual({});
  });

  it("reads the API's dates without shifting a day", () => {
    expect(formatEventDate("2027-01-15")).toMatch(/15/);
    expect(formatEventDate("2027-01-15T00:00:00.000Z")).toMatch(/15/);
  });
});

describe("EventCard", () => {
  it("says how to get a hidden address", () => {
    const { rerender } = renderWithProviders(
      <EventCard event={event({ address: null, address_visible: false, address_hidden_reason: "sign_in" })} currentUser={null} />
    );
    expect(screen.getByText(/Sign in to see the address/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in to RSVP" })).toHaveAttribute("href", "/login");

    rerender(
      <EventCard event={event({ address: null, address_visible: false, address_hidden_reason: "rsvp_approval", address_visibility: "approved" })} currentUser={fan} />
    );
    expect(screen.getByText(/Address shared with approved guests/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request to come" })).toBeInTheDocument();
  });

  it("asks to come, then shows the address once the event reloads approved", async () => {
    const onChange = vi.fn();
    axiosInstance.post.mockResolvedValueOnce({ data: { status: "pending" } });
    axiosInstance.get.mockResolvedValueOnce({ data: event({ my_rsvp: "pending", address: null }) });
    renderWithProviders(
      <EventCard event={event({ address: null, address_visibility: "approved", address_hidden_reason: "rsvp_approval" })} currentUser={fan} onChange={onChange} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Request to come" }));

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(axiosInstance.post).toHaveBeenCalledWith("/events/7/rsvp");
    expect(axiosInstance.get).toHaveBeenCalledWith("/events/7");
  });

  it("shows where an RSVP stands", () => {
    const { rerender } = renderWithProviders(<EventCard event={event({ my_rsvp: "pending" })} currentUser={fan} />);
    expect(screen.getByText(/waiting for the host/)).toBeInTheDocument();
    rerender(<EventCard event={event({ my_rsvp: "approved" })} currentUser={fan} />);
    expect(screen.getByText("You're going ✓")).toBeInTheDocument();
    rerender(<EventCard event={event({ my_rsvp: "declined" })} currentUser={fan} />);
    expect(screen.getByText(/didn't approve/)).toBeInTheDocument();
  });

  it("sends imported tour dates to Ticketmaster, with no RSVP or host menu", () => {
    renderWithProviders(
      <EventCard
        event={event({ source: "ticketmaster", user_id: null, username: null, artist_name: "Drake", ticket_url: "https://www.ticketmaster.com/e/1" })}
        currentUser={fan}
      />
    );
    expect(screen.getByRole("link", { name: /Tickets on Ticketmaster/ })).toHaveAttribute("href", "https://www.ticketmaster.com/e/1");
    expect(screen.queryByRole("button", { name: /RSVP/ })).not.toBeInTheDocument();
    expect(screen.getByText("Drake")).toBeInTheDocument();
  });

  it("lets the host approve RSVPs", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: [{ user_id: 9, username: "fan", status: "pending" }] });
    axiosInstance.patch.mockResolvedValueOnce({ data: { user_id: 9, status: "approved" } });
    renderWithProviders(<EventCard event={event({ is_mine: true, user_id: 9 })} currentUser={fan} />);

    fireEvent.click(screen.getByRole("button", { name: "RSVPs" }));
    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

    await waitFor(() => expect(screen.getByText("Approved")).toBeInTheDocument());
    expect(axiosInstance.patch).toHaveBeenCalledWith("/events/7/rsvps/9", { status: "approved" });
  });

  it("shows how far away it is", () => {
    renderWithProviders(<EventCard event={event({ distance_mi: 2.4 })} currentUser={null} />);
    expect(screen.getByText("2.4 mi away")).toBeInTheDocument();
  });
});

describe("NearbyEvents", () => {
  const realGeo = navigator.geolocation;
  const setGeo = (impl) => Object.defineProperty(navigator, "geolocation", { value: impl, configurable: true });
  afterEach(() => setGeo(realGeo));

  it("rounds the location to ~1 km before sending it, and lists what's near", async () => {
    setGeo({ getCurrentPosition: (ok) => ok({ coords: { latitude: 40.712776, longitude: -74.005974 } }) });
    axiosInstance.get.mockResolvedValueOnce({
      data: { radius_mi: 25, center: { lat: 40.71, lng: -74.01 }, events: [event({ distance_mi: 0.4 })] },
    });
    renderWithProviders(<NearbyEvents currentUser={null} />);

    fireEvent.click(screen.getByRole("button", { name: /Use my location/ }));

    expect(await screen.findByText("1 event within 25 miles")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/events/nearby", { params: { lat: 40.71, lng: -74.01 } });
  });

  it("searches a typed city when location is off", async () => {
    setGeo({ getCurrentPosition: (ok, fail) => fail({ code: 1 }) });
    renderWithProviders(<NearbyEvents currentUser={null} />);
    fireEvent.click(screen.getByRole("button", { name: /Use my location/ }));
    expect(await screen.findByText(/Location is off/)).toBeInTheDocument();

    axiosInstance.get.mockResolvedValueOnce({ data: { radius_mi: 25, center: { lat: 40.68, lng: -73.94 }, events: [] } });
    fireEvent.change(screen.getByRole("textbox", { name: "City or ZIP" }), { target: { value: "Brooklyn, NY" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("Nothing within 25 miles yet.")).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/events/nearby", { params: { place: "Brooklyn, NY" } });
  });

  it("reruns the same search for tonight, and shows the map", async () => {
    axiosInstance.get.mockResolvedValue({ data: { radius_mi: 25, center: { lat: 1, lng: 1 }, events: [event()] } });
    renderWithProviders(<NearbyEvents currentUser={null} />);
    fireEvent.change(screen.getByRole("textbox", { name: "City or ZIP" }), { target: { value: "10001" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByText("1 event within 25 miles");

    fireEvent.click(screen.getByRole("button", { name: "Tonight" }));
    await waitFor(() => expect(axiosInstance.get).toHaveBeenCalledTimes(2));
    const params = axiosInstance.get.mock.calls[1][1].params;
    expect(params.place).toBe("10001");
    expect(params.from).toBe(params.to);

    fireEvent.click(screen.getByRole("button", { name: "Map" }));
    expect(await screen.findByTestId("events-map")).toHaveTextContent("1 on the map");
  });

  it("says when a place can't be found", async () => {
    axiosInstance.get.mockRejectedValueOnce({ response: { status: 404 } });
    renderWithProviders(<NearbyEvents currentUser={null} />);
    fireEvent.change(screen.getByRole("textbox", { name: "City or ZIP" }), { target: { value: "Nowhere" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText(/Couldn't find that place/)).toBeInTheDocument();
  });
});

describe("EventCreator", () => {
  it("sends the address, who sees it and the ticket link, then says if it's on the map", async () => {
    axiosInstance.post.mockResolvedValueOnce({ data: { event_id: 1, nearby: "listed" } });
    renderWithProviders(<EventCreator onEventCreated={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add Event" }));

    fireEvent.change(screen.getByPlaceholderText("Event title *"), { target: { value: "House party" } });
    fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: "2027-01-15" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Street address" }), { target: { value: "1 Elm St" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "approved" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Ticket link" }), { target: { value: "https://tix.example/1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));

    expect(await screen.findByText("Posted. It's on the Near me map.")).toBeInTheDocument();
    const form = axiosInstance.post.mock.calls[0][1];
    expect(form.get("address")).toBe("1 Elm St");
    expect(form.get("address_visibility")).toBe("approved");
    expect(form.get("ticket_url")).toBe("https://tix.example/1");
  });

  it("tells someone who isn't a verified artist or approved host why it isn't nearby", async () => {
    axiosInstance.post.mockResolvedValueOnce({ data: { event_id: 1, nearby: "not_eligible" } });
    renderWithProviders(<EventCreator />);
    fireEvent.click(screen.getByRole("button", { name: "+ Add Event" }));
    fireEvent.change(screen.getByPlaceholderText("Event title *"), { target: { value: "x" } });
    fireEvent.change(document.querySelector('input[type="date"]'), { target: { value: "2027-01-15" } });
    fireEvent.click(screen.getByRole("button", { name: "Create Event" }));
    expect(await screen.findByText(/only shows events from verified artists and approved hosts/)).toBeInTheDocument();
  });
});

describe("Events page", () => {
  it("asks for imported tour dates too, and switches to Near me", async () => {
    axiosInstance.get.mockResolvedValueOnce({ data: [event()] });
    renderWithProviders(<Events />);

    expect(await screen.findByRole("article", { name: "Rooftop session" })).toBeInTheDocument();
    expect(axiosInstance.get).toHaveBeenCalledWith("/events", { params: { include: "imported" } });

    fireEvent.click(screen.getByRole("tab", { name: "Near me" }));
    expect(screen.getByRole("button", { name: /Use my location/ })).toBeInTheDocument();
  });
});

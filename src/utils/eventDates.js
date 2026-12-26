// Story 63: date ranges for "Near me", in the viewer's own time zone. The
// API takes from/to dates so "tonight" means the viewer's tonight, not
// the server's (UTC).

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * @param kind "any" | "tonight" | "weekend"
 * @param now  a Date (for tests)
 * @returns {{ from?: string, to?: string }}
 */
export function dateRange(kind, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (kind === "tonight") return { from: ymd(today), to: ymd(today) };
  if (kind === "weekend") {
    const day = today.getDay(); // 0 Sun … 6 Sat
    // Friday to Sunday; on a weekend day, from today to Sunday.
    const start = new Date(today);
    if (day >= 1 && day <= 4) start.setDate(today.getDate() + (5 - day));
    const end = new Date(today);
    end.setDate(today.getDate() + ((7 - day) % 7));
    return { from: ymd(start), to: ymd(end) };
  }
  return {};
}

/** "Fri, Jan 15" from a DATE the API sends as "2027-01-15" or an ISO timestamp. */
export function formatEventDate(value) {
  if (!value) return "";
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

/** "9:00 PM" from "21:00:00". */
export function formatEventTime(value) {
  if (!value) return null;
  const [h, m] = String(value).split(":");
  const d = new Date();
  d.setHours(Number(h), Number(m));
  return Number.isNaN(d.getTime()) ? null : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

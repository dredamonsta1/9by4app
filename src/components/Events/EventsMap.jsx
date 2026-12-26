import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatEventDate } from "../../utils/eventDates";
import styles from "./Nearby.module.css";

// The "Near me" map (Story 63). Leaflet with OpenStreetMap tiles: free, no
// key, attribution required. Loaded only when someone opens the map
// (React.lazy in NearbyEvents), so it costs nothing on the list.
//
// Events whose address is hidden from this viewer come with a rounded
// position (~1 km), so they're drawn as a shaded area, not a pin.

const escape = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export default function EventsMap({ center, events, radiusMi = 25, onSelect }) {
  const box = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);

  useEffect(() => {
    if (!box.current || map.current) return undefined;
    map.current = L.map(box.current, { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => {
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !center) return;
    layer.current.clearLayers();
    // The search area.
    L.circle([center.lat, center.lng], {
      radius: radiusMi * 1609.34,
      color: "#7c8cff",
      weight: 1,
      fillOpacity: 0.04,
      interactive: false,
    }).addTo(layer.current);

    const points = [[center.lat, center.lng]];
    for (const ev of events) {
      if (ev.lat == null || ev.lng == null) continue;
      points.push([ev.lat, ev.lng]);
      const popup = `<strong>${escape(ev.title)}</strong><br>${escape(formatEventDate(ev.event_date))}${
        ev.venue ? `<br>${escape(ev.venue)}` : ""
      }${ev.address_visible ? "" : "<br><em>Approximate area</em>"}`;
      const shape = ev.address_visible
        ? L.circleMarker([ev.lat, ev.lng], { radius: 8, color: "#0b0f1a", weight: 2, fillColor: "#d4ff3a", fillOpacity: 1 })
        : L.circle([ev.lat, ev.lng], { radius: 700, color: "#d4ff3a", weight: 1, dashArray: "4 4", fillOpacity: 0.18 });
      shape.bindPopup(popup).on("click", () => onSelect?.(ev.event_id)).addTo(layer.current);
    }
    if (points.length > 1) m.fitBounds(points, { padding: [30, 30], maxZoom: 14 });
    else m.setView([center.lat, center.lng], 11);
  }, [center, events, radiusMi, onSelect]);

  return <div ref={box} className={styles.map} role="region" aria-label="Map of events near you" />;
}

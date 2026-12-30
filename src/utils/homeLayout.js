// ── Home Page Layout Utilities ────────────────────────────────────────────────
// Shared between SettingsPage (editing) and HomePage (reading).

import { storage } from "./storage";

// Labels: "home.rows.<id>" in the translations
export const HOME_ROWS = [
  { id: "continue" },
  { id: "freeFilms" },
  { id: "recommended" },
  { id: "trendingMovies" },
  { id: "trendingTV" },
  { id: "topRated" },
];

const DEFAULT_ROW_ORDER = HOME_ROWS.map((r) => r.id);
const DEFAULT_ROW_VISIBLE = Object.fromEntries(
  HOME_ROWS.map((r) => [r.id, true]),
);

export function loadHomeLayout() {
  const savedOrder = storage.get("homeRowOrder");
  const savedVisible = storage.get("homeRowVisible");
  const knownIds = new Set(HOME_ROWS.map((r) => r.id));

  let order = DEFAULT_ROW_ORDER;
  if (savedOrder) {
    order = savedOrder.filter((id) => knownIds.has(id));
    // A row added by an update takes its usual place, after the one before it
    DEFAULT_ROW_ORDER.forEach((id, i) => {
      if (!order.includes(id)) order.splice(order.indexOf(DEFAULT_ROW_ORDER[i - 1]) + 1, 0, id);
    });
  }

  const visible = savedVisible
    ? { ...DEFAULT_ROW_VISIBLE, ...savedVisible }
    : DEFAULT_ROW_VISIBLE;

  return { order, visible };
}

export function saveHomeLayout(order, visible) {
  storage.set("homeRowOrder", order);
  storage.set("homeRowVisible", visible);
}

/** "carousel" (default) | "list" */
export function loadHomeViewMode() {
  return storage.get("homeViewMode") || "carousel";
}

export function saveHomeViewMode(mode) {
  storage.set("homeViewMode", mode);
}

export function loadStartPage() {
  return storage.get("startPage") || "home";
}

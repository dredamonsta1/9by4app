import { describe, it, expect, beforeEach } from "vitest";
import {
  THEME_KEY, applyTheme, nextChoice, resolveTheme, saveChoice, storedChoice,
} from "../../utils/theme";

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};

describe("theme choice", () => {
  it("defaults to System and ignores junk", () => {
    const s = memory();
    expect(storedChoice(s)).toBe("system");
    s.setItem(THEME_KEY, "purple");
    expect(storedChoice(s)).toBe("system");
  });

  it("remembers Light and Dark, and forgets System", () => {
    const s = memory();
    saveChoice("light", s);
    expect(storedChoice(s)).toBe("light");
    saveChoice("system", s);
    expect(s.getItem(THEME_KEY)).toBeNull();
  });

  it("survives storage that throws", () => {
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); } };
    expect(storedChoice(broken)).toBe("system");
    expect(() => saveChoice("light", broken)).not.toThrow();
  });

  it("steps System → Light → Dark → System", () => {
    expect(nextChoice("system")).toBe("light");
    expect(nextChoice("light")).toBe("dark");
    expect(nextChoice("dark")).toBe("system");
  });
});

describe("resolveTheme", () => {
  it("follows the phone or browser on System", () => {
    expect(resolveTheme("system", true, true)).toBe("light");
    expect(resolveTheme("system", false, true)).toBe("dark");
  });

  it("lets a manual pick override the system", () => {
    expect(resolveTheme("dark", true, true)).toBe("dark");
    expect(resolveTheme("light", false, true)).toBe("light");
  });

  it("stays dark for everyone while light mode is switched off", () => {
    expect(resolveTheme("light", true, false)).toBe("dark");
    expect(resolveTheme("system", true, false)).toBe("dark");
  });
});

describe("applyTheme", () => {
  beforeEach(() => {
    document.head.innerHTML = '<meta name="theme-color" content="#0A1420">';
  });

  it("marks <html> and recolours the browser bar", () => {
    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.querySelector('meta[name="theme-color"]').getAttribute("content")).toBe("#F6F7F9");
    applyTheme("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.querySelector('meta[name="theme-color"]').getAttribute("content")).toBe("#0A1420");
  });
});

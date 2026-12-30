import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AppStoreBadge, { APP_STORE_URL } from "../../components/AppStoreBadge/AppStoreBadge";
import Footer from "../../components/Footer/Footer";
import fs from "fs";
import path from "path";

describe("AppStoreBadge", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("links to StanBox's App Store listing in a new tab", () => {
    render(<AppStoreBadge />);
    const link = screen.getByRole("link", { name: /download stanbox on the app store/i });
    expect(link).toHaveAttribute("href", "https://apps.apple.com/us/app/stanbox/id6834952876");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("uses Apple's official badge artwork", () => {
    render(<AppStoreBadge />);
    expect(screen.getByRole("img").getAttribute("src")).toMatch(
      /^https:\/\/toolbox\.marketingtools\.apple\.com\/api\/v2\/badges\/download-on-the-app-store\/black\/en-us/
    );
  });

  it("is hidden on Android", () => {
    vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8)" });
    const { container } = render(<AppStoreBadge />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows in the footer on every page", () => {
    render(<MemoryRouter><Footer /></MemoryRouter>);
    expect(screen.getByRole("link", { name: /app store/i })).toHaveAttribute("href", APP_STORE_URL);
  });

  it("index.html carries the Smart App Banner for the same app", () => {
    const html = fs.readFileSync(path.resolve(__dirname, "../../../index.html"), "utf8");
    expect(html).toContain('<meta name="apple-itunes-app" content="app-id=6834952876" />');
  });
});

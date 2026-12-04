import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import TermsOfUse, { DMCA_AGENT } from "../../pages/TermsOfUse/TermsOfUse";

// The Terms drifted out of sync with the product once already: §9 described
// a Creator subscription with recurring charges for months after that model
// was retired, sitting directly above a section about one-time purchases.
// These tests pin the parts that would go stale the same way.
describe("TermsOfUse", () => {
  it("numbers its sections contiguously from 1", () => {
    render(<TermsOfUse />);

    const numbers = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => parseInt(h.textContent, 10));

    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it("denies rather than describes recurring billing", () => {
    const { container } = render(<TermsOfUse />);
    const text = container.textContent;

    // stanbox bills one-time purchases only; revenue is the 10% cut on
    // sales, not artist-account fees. Saying so is fine — the hazard is
    // language that implies a subscription actually exists.
    expect(text).toMatch(/does not sell subscriptions/i);
    expect(text).not.toMatch(/paid Creator subscription/i);
    expect(text).not.toMatch(/recurring charge/i);
    expect(text).not.toMatch(/until you cancel/i);
  });

  it("states the platform fee that the checkout actually applies", () => {
    const { container } = render(<TermsOfUse />);
    const text = container.textContent;

    // The default rate is app_settings.platform_fee_bps = 1000. Since Story 36
    // an artist can have a deal rate, so the Terms must not promise a flat
    // 10%/90% to every artist.
    expect(text).toMatch(/10% unless we have agreed a different rate with that artist/i);
    expect(text).not.toMatch(/remaining 90% goes to the artist/i);
  });

  it("doesn't put sales tax on artists, since buyers pay stanbox", () => {
    // Stripe's Connect setup is "buyers purchase from you" (destination
    // charges), so stanbox is the seller. Artists owe income tax on payouts,
    // not the sales tax on the sale.
    const { container } = render(<TermsOfUse />);
    const text = container.textContent;

    expect(text).toMatch(/you pay stanbox, and stanbox pays the artist/i);
    expect(text).toMatch(/shown at checkout before you pay/i);
    expect(text).toMatch(/income taxes on the payouts they receive/i);
    expect(text).not.toMatch(/responsible for any taxes arising from their sales/i);
  });

  it("credits MusicBrainz and ListenBrainz and states the tag license", () => {
    const { container } = render(<TermsOfUse />);
    const text = container.textContent;

    expect(text).toMatch(/MusicBrainz \(musicbrainz\.org\) and ListenBrainz/);
    expect(text).toMatch(/MetaBrainz Foundation/);
    expect(text).toMatch(/Attribution-NonCommercial-ShareAlike 3\.0/);
  });

    it("tells buyers their email goes to the artist", () => {
    const { container } = render(<TermsOfUse />);
    const text = container.textContent;

    expect(text).toMatch(/email address/i);
    expect(text).toMatch(/artist who sold it/i);
  });

  it("refers to the platform by its current name only", () => {
    const { container } = render(<TermsOfUse />);

    expect(container.textContent).not.toMatch(/crates\.fyi/i);
  });

  // The DMCA safe harbor needs the designated agent's details on our own
  // site, matching the Copyright Office directory (DMCA-1088451), plus a
  // repeat-infringer policy and the notice and counter-notice process.
  it("names the registered DMCA agent with full contact details", () => {
    const { container } = render(<TermsOfUse />);
    const section = container.querySelector("section#copyright");
    const text = section.textContent;

    expect(section.querySelector("h2").textContent).toBe("16. Copyright Infringement (DMCA)");
    expect(DMCA_AGENT).toEqual({
      registration: "DMCA-1088451",
      name: "Copyright Agent, StanBox",
      address: "125-14 Irwin Pl, Jamaica, NY 11434",
      phone: "(347) 594-6855",
      email: "copyright@onstanbox.com",
    });
    for (const value of Object.values(DMCA_AGENT)) expect(text).toContain(value);
  });

  it("explains notices, counter-notices and repeat infringers", () => {
    const { container } = render(<TermsOfUse />);
    const text = container.querySelector("section#copyright").textContent;

    expect(text).toMatch(/under penalty of perjury, that the information in your notice is accurate/);
    expect(text).toMatch(/good-faith belief that the use is not authorized/);
    expect(text).toMatch(/counter-notice/);
    expect(text).toMatch(/consent to the jurisdiction of the federal district court/);
    expect(text).toMatch(/terminate the accounts of users who repeatedly infringe/);
    expect(container.textContent).toMatch(/see section 16 for how to send a notice/);
  });

  it("scrolls to a section named in the link's hash", () => {
    const scrollIntoView = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scrollIntoView;
    window.history.pushState({}, "", "/terms#copyright");

    render(<TermsOfUse />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0].id).toBe("copyright");
    window.history.pushState({}, "", "/");
  });
});

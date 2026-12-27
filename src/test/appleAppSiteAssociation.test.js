import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

// iOS fetches this from onstanbox.com/.well-known/ to decide which links
// open the app. A typo here fails silently: links just keep opening Safari.
const root = path.resolve(__dirname, "../..");
const aasa = JSON.parse(fs.readFileSync(path.join(root, "public/.well-known/apple-app-site-association"), "utf8"));

describe("apple-app-site-association", () => {
  it("names the StanBox app (team + bundle id)", () => {
    expect(aasa.applinks.details[0].appIDs).toEqual(["2UMJU8XVAH.com.stanbox"]);
  });

  it("only claims invite links", () => {
    expect(aasa.applinks.details[0].components.map((c) => c["/"])).toEqual(["/i/*"]);
  });

  it("is served as JSON", () => {
    const headers = fs.readFileSync(path.join(root, "public/_headers"), "utf8");
    expect(headers).toMatch(/\/\.well-known\/apple-app-site-association\s+Content-Type: application\/json/);
  });
});

import { describe, expect, it } from "vitest";
import { addOlderBrowserColors } from "./older-browser-colors";

const THEME =
  ":root{--primary:#0071e1;--border:#dfe5ec}.dark{--primary:#33a2ff;--border:#ffffff1a}";
const mix = (name: string, n: number) => `color-mix(in oklab, var(--${name}) ${n}%, transparent)`;
const TEST = "@supports (color:color-mix(in lab,red,red))";

describe("addOlderBrowserColors", () => {
  it("gives the translucent colour to browsers without color-mix, in both themes", () => {
    const rule = `.tile{background-color:var(--primary)}${TEST}{.tile{background-color:${mix("primary", 10)}}}`;
    const out = addOlderBrowserColors(THEME + rule);
    expect(out).toContain("--primary-rgb:0,113,225");
    expect(out).toContain("--primary-rgb:51,162,255");
    const fallback = out.indexOf("rgba(var(--primary-rgb),0.1)");
    // After Tailwind's solid colour, before the rule newer browsers use.
    expect(fallback).toBeGreaterThan(out.indexOf("background-color:var(--primary)"));
    expect(fallback).toBeLessThan(out.indexOf(TEST));
    expect(out).toContain(mix("primary", 10));
  });
  it("counts the strength of a colour that is translucent itself", () => {
    const out = addOlderBrowserColors(`${THEME}${TEST}{.line{border-color:${mix("border", 50)}}}`);
    expect(out).toContain("rgba(var(--border-rgb),calc(var(--border-a)*0.5))");
    expect(out).toContain("--border-a:0.102");
    expect(out).not.toContain("--primary-a");
  });
  it("leaves alone what it does not know", () => {
    const css = `${TEST}{.x{color:${mix("color-white", 15)}}}`;
    expect(addOlderBrowserColors(css)).toBe(css);
  });
  it("draws gradients in browsers that cannot mix them in oklab", () => {
    const out = addOlderBrowserColors(".g{--tw-gradient-position:to bottom right in oklab}");
    expect(out).toMatch(/^\.g\{--tw-gradient-position:to bottom right\}/);
    expect(out).toMatch(/@supports \(background-image.*to bottom right in oklab/);
  });
});

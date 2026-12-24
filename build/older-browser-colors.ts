import postcss, { type Declaration } from "postcss";
import type { Plugin } from "vite";

/**
 * Keeps the site readable in browsers from before spring 2023, such as Chrome 109,
 * the last one for Windows 7 and 8.
 *
 * Tailwind writes a translucent colour (`bg-primary/10`) with `color-mix()`. Older
 * browsers do not know it and get Tailwind's fallback: the same colour at full
 * strength, so a blue icon lands on a blue tile. Here the fallback becomes the right
 * colour, `rgba()`, from channels read off the theme (`--primary` gives `--primary-rgb`).
 * Gradients get a fallback without `in oklab`, or older browsers would draw nothing.
 *
 * Newer browsers keep reading Tailwind's own rules, unchanged.
 */

const MIX = /color-mix\(in oklab,\s*var\(--([\w-]+)\)\s*([\d.]+)%,\s*transparent\)/g;
const HEX = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;
const GRADIENT_TEST = "(background-image:linear-gradient(in lab,red,red))";

function channels(hex: string) {
  const raw = hex.slice(1);
  const full = raw.length <= 4 ? [...raw].map((c) => c + c).join("") : raw;
  const [r, g, b, a = 255] = (full.match(/../g) ?? []).map((x) => parseInt(x, 16));
  return { rgb: `${r},${g},${b}`, alpha: Math.round((a / 255) * 1000) / 1000 };
}

const insideSupports = (node: Declaration) => {
  for (let up: postcss.AnyNode | postcss.Container | undefined = node.parent; up; up = up.parent) {
    if (up.type === "atrule" && (up as postcss.AtRule).name === "supports") return true;
  }
  return false;
};

export function addOlderBrowserColors(css: string): string {
  const root = postcss.parse(css);

  // Theme colours, in light and dark: their channels, for the fallbacks below.
  const known = new Map<string, boolean>();
  root.walkDecls(/^--(?!color-|tw-)/, (decl) => {
    if (insideSupports(decl) || !HEX.test(decl.value)) return;
    const { rgb, alpha } = channels(decl.value);
    const name = decl.prop.slice(2);
    known.set(name, known.get(name) || alpha !== 1);
    decl.after({ prop: `--${name}-rgb`, value: rgb });
    decl.after({ prop: `--${name}-a`, value: String(alpha) });
  });
  // Only the few colours that are translucent themselves need their own strength.
  root.walkDecls(/^--[\w-]+-a$/, (decl) => {
    if (!known.get(decl.prop.slice(2, -2))) decl.remove();
  });

  root.walkAtRules("supports", (at) => {
    if (!at.params.includes("color-mix(")) return;
    at.walkDecls((decl) => {
      let every = true;
      const value = decl.value.replace(MIX, (whole, name: string, percent: string) => {
        if (!known.has(name)) {
          every = false;
          return whole;
        }
        const strength = Number(percent) / 100;
        return known.get(name)
          ? `rgba(var(--${name}-rgb),calc(var(--${name}-a)*${strength}))`
          : `rgba(var(--${name}-rgb),${strength})`;
      });
      if (!every || value === decl.value || value.includes("color-mix(")) return;
      const rule = decl.parent;
      if (rule?.type !== "rule") return;
      const fallback = (rule as postcss.Rule).clone({ nodes: [] });
      fallback.append(decl.clone({ value }));
      at.before(fallback);
    });
  });

  root.walkDecls("--tw-gradient-position", (decl) => {
    const plain = decl.value.replace(/\s+in oklab$/, "");
    const rule = decl.parent;
    if (plain === decl.value || insideSupports(decl) || rule?.type !== "rule") return;
    const modern = (rule as postcss.Rule).clone({ nodes: [] });
    modern.append(decl.clone());
    rule.after(postcss.atRule({ name: "supports", params: GRADIENT_TEST, nodes: [modern] }));
    decl.value = plain;
  });

  return root.toString();
}

/** Runs on the finished stylesheet, after Tailwind and Vite's own CSS step. */
export function olderBrowserColors(): Plugin {
  return {
    name: "auditnova:older-browser-colors",
    apply: "build",
    transform(code, id) {
      if (!/\.css(\?|$)/.test(id) || !code.includes("color-mix(")) return null;
      return { code: addOlderBrowserColors(code), map: null };
    },
  };
}

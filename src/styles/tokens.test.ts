import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Checks that the design tokens meet WCAG 2.2 AA contrast in both themes. */
const css = readFileSync(resolve(__dirname, "../index.css"), "utf8");

function block(selector: string) {
  const start = css.indexOf(`${selector} {`);
  const end = css.indexOf("}", start);
  const tokens: Record<string, string> = {};
  for (const match of css.slice(start, end).matchAll(/--t-([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)) tokens[match[1]] = match[2];
  return tokens;
}

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((index) => channel(parseInt(hex.slice(index, index + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** [foreground, background, minimum ratio, description] */
const pairs: [string, string, number, string][] = [
  ["ink", "surface", 4.5, "body text on panels"],
  ["ink", "cloud", 4.5, "body text on the page"],
  ["neutral", "surface", 4.5, "secondary text on panels"],
  ["neutral", "cloud", 4.5, "secondary text on the page"],
  ["primary", "surface", 4.5, "links on panels"],
  ["primary", "cloud", 4.5, "links on the page"],
  ["primary", "primary-soft", 4.5, "active navigation"],
  ["on-accent", "primary", 4.5, "primary buttons and the sign-in shape"],
  ["on-accent", "danger-ink", 4.5, "destructive buttons"],
  ["teal-ink", "teal-soft", 4.5, "success badges"],
  ["amber-ink", "amber-soft", 4.5, "warning badges"],
  ["danger-ink", "danger-soft", 4.5, "error badges and banners"],
  ["danger-ink", "surface", 4.5, "error text"],
  ["teal-ink", "surface", 4.5, "success text"],
  ["amber-ink", "surface", 4.5, "warning text"],
];

describe.each([
  ["light", block(":root")],
  ["dark", block(":root.dark")],
] as const)("%s theme contrast", (_name, tokens) => {
  it.each(pairs)("%s on %s is at least %s:1 (%s)", (foreground, background, minimum) => {
    expect(tokens[foreground], `${foreground} token`).toBeDefined();
    expect(tokens[background], `${background} token`).toBeDefined();
    expect(contrast(tokens[foreground], tokens[background])).toBeGreaterThanOrEqual(minimum);
  });
});

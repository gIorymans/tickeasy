/**
 * Prefixes every theme variable exported by `designmd export --format css-tailwind`
 * so a second design system can live next to DESIGN.md in the same Tailwind build.
 *
 * Usage: designmd export ... | node scripts/prefix-theme.mjs <prefix> > out.css
 * Example: `--color-primary` becomes `--color-admin-primary` (utility `bg-admin-primary`).
 */
import { text } from "node:stream/consumers";

const prefix = process.argv[2];
if (!prefix || !/^[a-z][a-z0-9-]*$/.test(prefix)) {
  console.error("Usage: node scripts/prefix-theme.mjs <prefix>  (lowercase letters, digits, hyphens)");
  process.exit(1);
}

// Longer namespaces first so `font-weight` is not matched as `font`.
const NAMESPACES = ["font-weight", "color", "font", "text", "tracking", "leading", "radius", "spacing"];
const variable = new RegExp(`^(\\s*--)(${NAMESPACES.join("|")})-(?!${prefix}-)`, "gm");

const input = await text(process.stdin);
if (!input.includes("@theme")) {
  console.error("Input is not a Tailwind @theme export.");
  process.exit(1);
}

const header = `/* Generated from ADMIN_DESIGN.md by \`npm run design:export:admin\`. Do not edit. */\n`;
process.stdout.write(header + input.replace(variable, `$1$2-${prefix}-`));

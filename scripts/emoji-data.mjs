// Builds the Emoji Maker's picker data from emojibase-data (MIT), which is
// generated from Unicode's own emoji list. Run it only to update the emoji
// (e.g. a new Unicode version comes out); the result is committed, and the
// site itself has no dependency on emojibase.
//
//   npm pack emojibase-data && tar -xzf emojibase-data-*.tgz
//   node scripts/emoji-data.mjs ./package
//   rm -rf package emojibase-data-*.tgz
//
// Output: src/pages/emoji-maker/emoji-data.json
//   { groups: ["Smileys", ...], emoji: [["😀", 0, "grinning face grin ...", 1], ...] }
//   Each entry: the emoji, its group index, the words search matches on
//   (name, keywords and Slack's shortcode names, e.g. "rocket" for 🚀), and
//   the Unicode emoji version it arrived in (newer ones may not draw everywhere).

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] ?? "node_modules/emojibase-data";
const read = (p) => JSON.parse(readFileSync(join(dir, p), "utf8"));

const data = read("en/data.json");
const slack = read("en/shortcodes/iamcal.json"); // Slack uses iamcal's names

// emojibase group ids -> our tab names; 2 is "component" (skin tones, hair),
// which aren't emoji on their own.
const GROUPS = {
  0: "Smileys",
  1: "People",
  3: "Animals & nature",
  4: "Food & drink",
  5: "Travel & places",
  6: "Activities",
  7: "Objects",
  8: "Symbols",
  9: "Flags",
};
const ids = Object.keys(GROUPS).map(Number);

// Extra search words for things people say at work.
const EXTRA = {
  "👍": "lgtm approve approved",
  "🚀": "ship deploy release",
  "🚢": "ship it",
  "✅": "done ok passed",
  "❌": "failed no nope",
  "👀": "looking review watching",
  "🎉": "congrats party shipped",
  "🔥": "lit hot",
  "🙏": "thanks thank you please",
  "😂": "lol lmao",
  "🐛": "bug",
  "🤔": "hmm",
  "🫡": "on it",
};

const emoji = data
  .filter((e) => ids.includes(e.group))
  .sort((a, b) => a.order - b.order)
  .map((e) => {
    const codes = [slack[e.hexcode] ?? []].flat().map((c) => c.replace(/_/g, " "));
    const extra = EXTRA[e.emoji] ? [EXTRA[e.emoji]] : [];
    const words = [...new Set([e.label, ...(e.tags ?? []), ...codes, ...extra].map((w) => w.toLowerCase()))];
    // Skin-tone variants (e.skins) are left out for now: same emoji, 5 more times.
    return [e.emoji, ids.indexOf(e.group), words.join(" "), e.version];
  });

const out = "src/pages/emoji-maker/emoji-data.json";
writeFileSync(out, JSON.stringify({ groups: Object.values(GROUPS), emoji }));
console.log(`${emoji.length} emoji -> ${out}`);

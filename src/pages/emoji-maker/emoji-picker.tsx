import { useEffect, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/modal/modal";

// No library: the emoji list is a JSON file in this folder, made by
// scripts/emoji-data.mjs. It's loaded only when the picker first opens.
type Entry = [emoji: string, group: number, words: string, version: number];
type Data = { groups: string[]; emoji: Entry[] };

let dataPromise: Promise<Data> | null = null;
const loadData = () => (dataPromise ??= import("./emoji-data.json").then((m) => m.default as Data));

const RECENT_KEY = "emoji-maker:recent";
const MAX_RECENT = 24;
const COLUMNS = 8;
const MAX_RESULTS = 160;

const readRecent = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
};
const saveRecent = (list: string[]) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // private mode or storage full: recents just won't stick
  }
};

// Emoji up to Unicode 13 (2020) draw on every current system. Newer ones can
// show up as empty or hex-code boxes on older phones and computers, and joined
// emoji (👩‍💻) can fall apart into pieces. Those newer ones get drawn on a tiny
// canvas first: a real emoji is in color and one emoji wide.
const ALWAYS_SUPPORTED = 13;
const supportCache = new Map<string, boolean>();
type Probe = { colorful: (s: string) => boolean; measure: (s: string) => number; width: number };
let probe: Probe | null = null;

const makeProbe = (): Probe | null => {
  const c = document.createElement("canvas");
  c.width = c.height = 24;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.font = "20px sans-serif";
  ctx.textBaseline = "top";
  const colorful = (s: string) => {
    ctx.clearRect(0, 0, 24, 24);
    ctx.fillStyle = "#000";
    ctx.fillText(s, 0, 0);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 128 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) {
        return true;
      }
    }
    return false;
  };
  const measure = (s: string) => ctx.measureText(s).width;
  return { colorful, measure, width: measure("😀") };
};

const isSupported = ([emoji, , , version]: Entry) => {
  if (version <= ALWAYS_SUPPORTED) return true;
  const cached = supportCache.get(emoji);
  if (cached !== undefined) return cached;
  probe ??= makeProbe();
  if (!probe) return true;
  const ok = probe.measure(emoji) < probe.width * 1.5 && probe.colorful(emoji);
  supportCache.set(emoji, ok);
  return ok;
};

export const EmojiPicker = ({ open, onClose, onPick }: {
  open: boolean;
  onClose: () => void;
  onPick: (emoji: string) => void;
}) => {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<number>(-1); // -1 = recent
  const [recent, setRecent] = useState<string[]>(readRecent);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    loadData().then(setData).catch(() => setFailed(true));
    setQuery("");
    setTab(readRecent().length ? -1 : 0);
    setTimeout(() => searchRef.current?.focus(), 0);
  }, [open]);

  const list = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    let items: Entry[];
    if (q) {
      const terms = q.split(/\s+/);
      items = data.emoji.filter(([e, , words]) => e === q || terms.every((t) => words.includes(t)));
    } else if (tab === -1) {
      const byEmoji = new Map(data.emoji.map((entry) => [entry[0], entry]));
      items = recent.map((e) => byEmoji.get(e)).filter((x): x is Entry => !!x);
    } else {
      items = data.emoji.filter(([, g]) => g === tab);
    }
    return items.filter(isSupported).slice(0, q ? MAX_RESULTS : undefined).map(([e]) => e);
  }, [data, query, tab, recent]);

  const nameOf = useMemo(() => {
    const map = new Map<string, string>();
    data?.emoji.forEach(([e, , words]) => map.set(e, words.split(" ").slice(0, 4).join(" ")));
    return map;
  }, [data]);

  const pick = (emoji: string) => {
    const next = [emoji, ...recent.filter((e) => e !== emoji)].slice(0, MAX_RECENT);
    setRecent(next);
    saveRecent(next);
    onPick(emoji);
  };

  // Arrow keys move between emoji; Enter (the button's default) picks.
  const onGridKey = (e: React.KeyboardEvent) => {
    const buttons = [...(gridRef.current?.querySelectorAll("button") ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLUMNS, ArrowUp: -COLUMNS }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = i + step;
    if (next < 0) searchRef.current?.focus();
    else buttons[Math.min(next, buttons.length - 1)]?.focus();
  };

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      gridRef.current?.querySelector("button")?.focus();
    }
    if (e.key === "Enter" && list[0]) {
      e.preventDefault();
      pick(list[0]);
    }
  };

  const tabs = [{ id: -1, label: "Recent", icon: "🕘" }].concat(
    (data?.groups ?? []).map((label, id) => ({
      id,
      label,
      icon: ["😀", "👋", "🐶", "🍕", "✈️", "⚽", "💡", "❤️", "🏁"][id] ?? "•",
    })),
  );

  return (
    <Modal title="Add an emoji" visible={open} onClose={onClose}>
      <div className="mt-3 flex flex-col gap-3 text-left">
        <input
          ref={searchRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onSearchKey}
          placeholder='Search: "fire", "lgtm", "ship"...'
          aria-label="Search emoji"
          className="w-full rounded-lg border border-[var(--mx-line)] bg-transparent px-3 py-2 text-base focus:outline focus:outline-2 focus:outline-[var(--mx-accent)]"
        />

        {!query && (
          <div className="flex gap-1 overflow-x-auto pb-1" role="tablist" aria-label="Emoji categories">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                title={t.label}
                onClick={() => setTab(t.id)}
                className={`flex h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-xl ${
                  tab === t.id ? "bg-[var(--mx-accent)]/20 outline outline-2 outline-[var(--mx-accent)]" : ""
                }`}
              >
                <span aria-hidden="true">{t.icon}</span>
                <span className="sr-only">{t.label}</span>
              </button>
            ))}
          </div>
        )}

        <p className="text-sm font-semibold text-[var(--mx-muted)]" aria-live="polite">
          {failed
            ? "Couldn't load the emoji list. Check your connection and reopen this."
            : !data
            ? "Loading emoji..."
            : query
            ? `${list.length}${list.length === MAX_RESULTS ? "+" : ""} result${list.length === 1 ? "" : "s"}`
            : tab === -1
            ? list.length ? "Recently used" : "Nothing yet: emoji you pick show up here."
            : data.groups[tab]}
        </p>

        <div
          ref={gridRef}
          onKeyDown={onGridKey}
          className="grid max-h-[50vh] grid-cols-8 gap-1 overflow-y-auto"
        >
          {list.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => pick(emoji)}
              title={nameOf.get(emoji)}
              aria-label={nameOf.get(emoji) ?? emoji}
              className="flex aspect-square min-h-11 items-center justify-center rounded-lg text-2xl hover:bg-[var(--mx-accent)]/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mx-accent)]"
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};

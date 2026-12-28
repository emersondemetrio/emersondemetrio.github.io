import { CurrencyProvider, Lab, Launch, Link, Repo } from "./types";
import {
  FaInstagram,
  FaEnvelope,
  FaTwitter,
  FaLinkedin,
  FaGithub,
  FaFileCode,
  FaCodepen,
  FaYoutube,
  FaListUl,
  FaSoundcloud,
  FaSpotify,
  FaTumblr,
} from "react-icons/fa";
export const GITHUB_URL = "https://github.com/emersondemetrio/emersondemetrio.github.io/blob/main/";
export const API_URL = "https://api.exchangerate-api.com/v4/latest/";

export const handle = "@emersondemetrio";

export const HomeUrl = {
  title: "~/emersondemetrio",
  url: "https://emerson.run",
};

const Instagram: Link = {
  title: "Instagram",
  url: "https://instagram.com/emersondemetrio/",
  handle: "@emersondemetrio",
  ranking: 9,
  category: "social",
  about: "Instagram profile",
  icon: FaInstagram,
};

export const Links: Array<Link> = [
  {
    title: "email",
    url: `mailto:${atob('ZW1lci5kZW1ldHJpb0BnbWFpbC5jb20=')}`,
    category: "social",
    handle: `${atob('ZW1lci5kZW1ldHJpb0BnbWFpbC5jb20=')}`,
    ranking: 0,
    keepFocus: false,
    about: "Email",
    icon: FaEnvelope,
  },
  Instagram,
  {
    title: "x (Twitter)",
    url: "https://x.com/emersondemetrio/",
    category: "social",
    handle: "@emersondemetrio",
    ranking: 10,
    about: "X profile",
    icon: FaTwitter,
  },
  {
    title: "LinkedIn",
    url: "https://linkedin.com/in/emersondemetrio/",
    category: "professional",
    handle: "@emersondemetrio",
    ranking: 2,
    about: "LinkedIn profile",
    icon: FaLinkedin,
  },
  {
    title: "GitHub",
    url: "https://github.com/emersondemetrio?tab=repositories",
    category: "professional",
    handle: "@emersondemetrio",
    ranking: 1,
    about: "GitHub profile",
    icon: FaGithub,
  },
  {
    title: "Gist",
    url: "https://gist.github.com/emersondemetrio",
    category: "professional",
    handle: "@emersondemetrio",
    ranking: 3,
    about: "Gist profile",
    icon: FaFileCode,
  },
  {
    title: "CodePen",
    url: "https://codepen.io/emersondemetrio/",
    category: "professional",
    handle: "@emersondemetrio",
    ranking: 4,
    about: "CodePen profile",
    icon: FaCodepen,
  },
  {
    title: "YouTube",
    url: "https://youtube.com/@emersondemetrio/videos",
    category: "arts",
    handle: "@emersondemetrio",
    ranking: 5,
    about: "YouTube channel",
    icon: FaYoutube,
  },
  {
    title: "Playlists",
    url: "https://youtube.com/@emersondemetrio/playlists",
    category: "arts",
    handle: "YT Playlists",
    ranking: 6,
    about: "YouTube playlists",
    icon: FaListUl,
  },
  {
    title: "SoundCloud",
    url: "https://soundcloud.com/emersondemetrio/tracks",
    category: "arts",
    handle: "@emersondemetrio",
    ranking: 7,
    about: "SoundCloud profile",
    icon: FaSoundcloud,
  },
  {
    title: "Spotify",
    url: "https://open.spotify.com/user/12156014938",
    category: "arts",
    handle: "@emersondemetrio",
    ranking: 8,
    about: "Spotify profile",
    icon: FaSpotify,
  },
  {
    title: "Blog",
    url: "https://badcompiler.tumblr.com",
    category: "arts",
    handle: "@badcompiler",
    ranking: 10,
    about: "Personal Blog",
    icon: FaTumblr,
  }
];

export type AvailableLinks =
  | "instagram"
  | "twitter"
  | "linkedin"
  | "github"
  | "gist"
  | "codepen"
  | "youtube"
  | "playlists"
  | "soundcloud"
  | "spotify"
  | "blog";

export const linkGet = (title: AvailableLinks): Link => {
  const found = Links.find((link) => link.title.toLowerCase() === title);

  if (!found) {
    return Instagram;
  }

  return found;
};

export const CurrencyProviders: CurrencyProvider[] = [
  {
    name: "Wise",
    nickname: "wis",
    url: (base, target, amount) => {
      const wiseLikeUrl = `${base}-to-${target}-rate?amount=${amount}`.toLocaleLowerCase();
      return `https://wise.com/us/currency-converter/${wiseLikeUrl}`;
    },
  },
  {
    name: "Google",
    nickname: "ggl",
    url: (base, target, amount) => `https://google.com/search?q=${amount}+${base}+to+${target}`,
  },
];

export const REPOS: Record<string, Repo> = {
  timezones: {
    name: "Timezones",
    url: `${GITHUB_URL}src/pages/timezones/timezones.tsx`,
  },
  weather: {
    name: "Weather App",
    url: `${GITHUB_URL}src/pages/weather-app/weather-app.tsx`,
  },
  codepen: {
    name: "Code Pen",
    url: `${GITHUB_URL}src/pages/code-pen/pens`,
  },
};

export const MAX_CURRENCY_CONVERT = 5_000_000;

export const githubBaseUrl =
  "https://github.com/emersondemetrio/emersondemetrio.github.io/blob/main/src";

// Newest first. Shown in the carousel at the top of the home page.
export const launches: Launch[] = [
  {
    title: "Shoegaze",
    description: "Every shoegaze song I ever loved, in one place. Flip through the records, hit play.",
    tech: "Plain HTML, CSS and JS",
    link: "https://emerson.run/shoegaze/",
    cover: "shoegaze",
  },
  {
    title: "Back to IT",
    description: "For people who studied IT once and stopped. 168 days, one task a day.",
    tech: "Plain HTML, EN / PT",
    link: "https://emerson.run/it-newcomer/",
    cover: "back-to-it",
  },
  {
    title: "Python course",
    description: "Free, for people who never programmed. Starts at files and folders, ends with a real app.",
    tech: "MkDocs, EN / PT",
    link: "https://emerson.run/python-course/",
    cover: "python",
  },
];

export const experiments: Lab[] = [
  {
    title: "Remove Background",
    description: "Erases plain backgrounds from images, in the browser.",
    link: "#/labs/background",
    repo: `${githubBaseUrl}/pages/remove-background/remove-background.tsx`,
  },
  {
    title: "Canvas Game",
    description: "Rock, paper and scissors bouncing around a canvas until one wins.",
    link: "#/labs/game",
    repo: `${githubBaseUrl}/pages/canvas-game/canvas-game.tsx`,
  },
  {
    title: "Weather App",
    description: "Time and weather in the cities I check the most.",
    link: "#/labs/weather",
    repo: `${githubBaseUrl}/pages/weather-app/weather-app.tsx`,
  },
  {
    title: "Code Pens",
    description: "Two text tools: Slack alphabet emoji and URL to JSON.",
    link: "#/labs/code-pen",
    repo: `${githubBaseUrl}/pages/code-pen/code-pen.tsx`,
  },
  {
    title: "Countdown",
    description: "Pick a date, name it, share the link.",
    link: "#/labs/countdown",
    repo: `${githubBaseUrl}/pages/countdown/countdown.tsx`,
  },
  {
    title: "Camera",
    description: "Your webcam with flip, zoom and capture.",
    link: "#/labs/camera",
    repo: `${githubBaseUrl}/pages/camera/camera.tsx`,
  },
  {
    title: "Pasteable",
    description: "Paste an image from your clipboard and download it.",
    link: "#/labs/paste",
    repo: `${githubBaseUrl}/pages/pasteable/pasteable.tsx`,
  },
  {
    title: "Audio FX",
    description: "Guitar-pedal style effects for your audio files. Tone.js and FFmpeg.",
    link: "#/labs/audio-fx",
    repo: `${githubBaseUrl}/pages/audio-fx/audio-fx.tsx`,
  },
  {
    title: "White Noise",
    description: "Rain-like noise from the Web Audio API.",
    link: "#/labs/white-noise",
    repo: `${githubBaseUrl}/pages/white-noise/white-noise.tsx`,
  },
  {
    title: "Emoji Maker",
    description: "Text to Slack emoji, as PNG or animated GIF.",
    link: "#/labs/emoji",
    repo: `${githubBaseUrl}/pages/emoji-maker/emoji-maker.tsx`,
  },
];

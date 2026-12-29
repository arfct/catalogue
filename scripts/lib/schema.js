// What an entry may contain, shared by the build (.eleventy.js), the checker
// and the importer so the three can't drift apart.

const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");

const CONFIG_FILE = "catalogue.config.yml";

// Built-in `links` keys, in the order the entry page lists them. `hosts`
// limits where a link may point; an empty list allows any https URL.
const BUILTIN_LINK_KINDS = {
  app: { label: "Web app", hosts: [] },
  app_store: { label: "App Store", hosts: ["apps.apple.com"] },
  mac_app_store: { label: "Mac App Store", hosts: ["apps.apple.com"] },
  testflight: { label: "TestFlight", hosts: ["testflight.apple.com"] },
  play: { label: "Google Play", hosts: ["play.google.com"] },
  play_testing: { label: "Google Play testing", hosts: ["play.google.com"] },
  chrome_web_store: { label: "Chrome Web Store", hosts: ["chromewebstore.google.com", "chrome.google.com"] },
  source: { label: "Source", hosts: [] },
};

// A tag that says the product runs somewhere with a store, mapped to the links
// that would let a visitor get it there. Used only to warn.
const STORE_TAGS = {
  ios: ["app_store", "testflight"],
  ipados: ["app_store", "testflight"],
  macos: ["mac_app_store", "app_store", "testflight"],
  visionos: ["app_store", "testflight"],
  android: ["play", "play_testing"],
  "wear-os": ["play", "play_testing"],
  "browser-extension": ["chrome_web_store"],
};

const ICON_SHAPES = ["squircle", "circle", "none"];

// Where a project stands, in the order the index lists them within a group:
// released work first, retired work last. An entry without one counts as wip.
const STATUSES = {
  released: "Released",
  beta: "Beta",
  wip: "In progress",
  retired: "Retired",
};
const STATUS_ORDER = Object.keys(STATUSES);

function loadConfig(file = CONFIG_FILE) {
  return yaml.load(fs.readFileSync(file, "utf8")) || {};
}

function linkKinds(config) {
  return { ...BUILTIN_LINK_KINDS, ...(config.link_kinds || {}) };
}

// `categories` may be a list of ids or of {id, label}. A site that sets none
// has one implicit category, so entries never need the field.
function categories(config) {
  const list = config.categories?.length ? config.categories : [{ id: "project", label: "Projects" }];
  return list.map((c) => (typeof c === "string" ? { id: c, label: c[0].toUpperCase() + c.slice(1) } : c));
}

// The tags entries may use: the template's tags.base.yml plus the site's
// optional tags.yml. Either file is a map of group to {tag: label}; tags.yml
// may also be a plain list, or a map of groups to lists, and those tags show
// as written. Returns Map<tag, {label, group}>.
function readTagFile(file, tags) {
  if (!fs.existsSync(file)) return;
  const data = yaml.load(fs.readFileSync(file, "utf8")) || {};
  const add = (tag, label, group) => tags.set(String(tag), { label: String(label ?? tag), group });
  if (Array.isArray(data)) return data.forEach((tag) => add(tag, tag, null));
  for (const [group, list] of Object.entries(data)) {
    if (Array.isArray(list)) list.forEach((tag) => add(tag, tag, group));
    else for (const [tag, label] of Object.entries(list || {})) add(tag, label, group);
  }
}

function tagVocabulary({ base = path.join(__dirname, "../../tags.base.yml"), site = "tags.yml" } = {}) {
  const tags = new Map();
  readTagFile(base, tags);
  if (site) readTagFile(site, tags);
  return tags;
}

// The year of an entry's date (YYYY-MM, YYYY, or a full date), "" without one.
function entryYear(value) {
  const text = value instanceof Date ? value.toISOString() : String(value ?? "");
  return (text.match(/^\d{4}/) || [""])[0];
}

// An entry's date in words: "December 2026" for YYYY-MM, the year alone for
// YYYY. Nothing is added that the entry doesn't state.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function entryDateText(value) {
  const text = value instanceof Date ? value.toISOString().slice(0, 7) : String(value ?? "");
  const [, year, month] = text.match(/^(\d{4})(?:-(\d{2}))?/) || [];
  if (!year) return text;
  return MONTHS[Number(month) - 1] ? `${MONTHS[Number(month) - 1]} ${year}` : year;
}

// Platforms the index filters as one: the first tag stands for them all.
const FILTERED_TOGETHER = [["ios", "ipados"]];

// The platforms an entry is filtered by, from its tags.
function entryPlatforms(entryTags, vocabulary) {
  const platforms = (entryTags || []).map(String).filter((tag) => vocabulary.get(tag)?.group === "platform");
  return [...new Set(platforms.map((tag) => FILTERED_TOGETHER.find((set) => set.includes(tag))?.[0] || tag))];
}

// A platform's label in the filters: "iOS / iPadOS" for ones filtered as one.
function platformLabel(tag, vocabulary) {
  const set = FILTERED_TOGETHER.find(([first]) => first === tag) || [tag];
  return set.map((t) => vocabulary.get(t)?.label).filter(Boolean).join(" / ");
}

// The index's filters: type (the category), platform and year, each with the
// values its entries use. Types keep the configured order, platforms the order
// of the tag files, and years run newest first. A filter with fewer than two
// values can't narrow anything, so it is left out.
function indexFilters(groups, vocabulary) {
  const entries = groups.flatMap((g) => g.entries);
  const platforms = new Set(entries.flatMap((e) => entryPlatforms(e.data.tags, vocabulary)));
  const years = new Set(entries.map((e) => entryYear(e.data.date)).filter(Boolean));
  return [
    { id: "type", label: "Type", options: groups.map((g) => ({ value: g.id, label: g.label })) },
    {
      id: "platform",
      label: "Platform",
      options: [...vocabulary].filter(([tag]) => platforms.has(tag)).map(([tag]) => ({ value: tag, label: platformLabel(tag, vocabulary) })),
    },
    { id: "year", label: "Year", options: [...years].sort().reverse().map((year) => ({ value: year, label: year })) },
  ].filter((filter) => filter.options.length > 1);
}

// `contributors.yml` is optional: a map of GitHub login to {name, url, ...}.
// Entries credit people by login; the build fills in the rest from here.
function contributors(file = "contributors.yml") {
  if (!fs.existsSync(file)) return null;
  return yaml.load(fs.readFileSync(file, "utf8")) || {};
}

const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

// A credit is a GitHub login ("dps") or an object ({name, role, url} or
// {github, role}). Resolves either to {name, url, role, github} for display:
// contributors.yml supplies the name and link, and a login missing there
// shows as itself, linked to its GitHub profile.
function resolveCredit(item, people = {}) {
  const entry = typeof item === "string" ? { github: item } : { ...(item || {}) };
  if (!entry.github) return entry;
  const known = (people || {})[entry.github] || {};
  return {
    ...known,
    ...entry,
    name: entry.name || known.name || entry.github,
    url: entry.url || known.url || `https://github.com/${entry.github}`,
  };
}

function sourceDir(config) {
  return (config.source_dir || ".artifact").replace(/\/$/, "");
}

// Split a Markdown file into its frontmatter object and body text. The body is
// returned exactly as written so imports never reflow an author's prose.
function parseEntry(text) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error("no frontmatter block");
  return { data: yaml.load(match[1]) || {}, body: match[2] };
}

// The order fields are written in, matching projects/_sample.md. Anything else
// follows, in the order the author wrote it.
const FIELD_ORDER = [
  "title", "date", "status", "category", "tags", "url", "links", "media", "media_type", "icon", "icon_macos", "icon_shape", "wordmark", "summary",
  "og_image", "client", "role", "credits", "formerly", "unconfirmed", "source", "source_commit",
];

function formatEntry(data, body, header) {
  const ordered = {};
  for (const key of FIELD_ORDER) if (data[key] !== undefined) ordered[key] = data[key];
  for (const key of Object.keys(data)) if (!(key in ordered)) ordered[key] = data[key];
  const front = yaml.dump(ordered, { lineWidth: -1, noRefs: true, quotingType: '"' });
  return `---\n${header ? `# ${header}\n` : ""}${front}---\n${body}`;
}

// Width and height of a PNG or JPEG from its header bytes, without decoding.
function imageSize(buffer) {
  if (buffer.length > 24 && buffer.readUInt32BE(0) === 0x89504e47) {
    return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), alpha: [4, 6].includes(buffer[25]) };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) return null;
      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5), alpha: false };
      }
      offset += 2 + length;
    }
  }
  return null;
}

// An entry's own link-preview image (`og_image`) must be exactly this size.
const OG_IMAGE = { width: 1200, height: 630, maxBytes: 600 * 1024 };

const ICON_FILES = (slug) => [`${slug}.icon.png`, `${slug}.icon.svg`, "icon.png", "icon.svg"];
// A macOS-style icon: 1024 square, transparent, with the shape, margin and
// shadow of Apple's icon grid already drawn. Shown as is, never masked.
// An entry's wordmark, set in place of its title on the composed X card.
const WORDMARK_FILES = (slug) => [`${slug}.wordmark.svg`, `${slug}.wordmark.png`, "wordmark.svg", "wordmark.png"];
const ICON_MACOS_FILES = (slug) => [`${slug}.icon-macos.png`, "icon-macos.png"];

module.exports = {
  BUILTIN_LINK_KINDS,
  STORE_TAGS,
  ICON_SHAPES,
  STATUSES,
  STATUS_ORDER,
  ICON_FILES,
  ICON_MACOS_FILES,
  WORDMARK_FILES,
  OG_IMAGE,
  loadConfig,
  linkKinds,
  categories,
  tagVocabulary,
  entryYear,
  entryPlatforms,
  indexFilters,
  entryDateText,
  contributors,
  GITHUB_LOGIN,
  resolveCredit,
  sourceDir,
  parseEntry,
  formatEntry,
  imageSize,
};

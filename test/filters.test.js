const test = require("node:test");
const assert = require("node:assert");
const schema = require("../scripts/lib/schema");

const vocabulary = schema.tagVocabulary({ site: null });
const entry = (date, tags) => ({ data: { date, tags } });

test("the year is read from every form a date takes", () => {
  assert.strictEqual(schema.entryYear("2024-06"), "2024");
  assert.strictEqual(schema.entryYear(2016), "2016");
  assert.strictEqual(schema.entryYear(new Date(Date.UTC(2020, 0, 1))), "2020");
  assert.strictEqual(schema.entryYear(undefined), "");
});

test("a date reads in words, with no more than the entry states", () => {
  assert.strictEqual(schema.entryDateText("2026-12"), "December 2026");
  assert.strictEqual(schema.entryDateText(2016), "2016");
  assert.strictEqual(schema.entryDateText("2020"), "2020");
  assert.strictEqual(schema.entryDateText(new Date(Date.UTC(2024, 5, 1))), "June 2024");
  assert.strictEqual(schema.entryDateText(undefined), "");
});

test("filters list the values in use, in order", () => {
  const groups = [
    { id: "product", label: "Products", entries: [entry("2024-06", ["android", "web", "time"]), entry(2016, ["web"])] },
    { id: "game", label: "Games", entries: [entry("2026-01", ["game", "web"]), entry("2026-02")] },
  ];
  const [type, platform, year] = schema.indexFilters(groups, vocabulary);
  assert.deepStrictEqual(type.options.map((o) => o.value), ["product", "game"]);
  assert.deepStrictEqual(platform.options, [
    { value: "web", label: "Web" },
    { value: "android", label: "Android" },
  ]);
  assert.deepStrictEqual(year.options.map((o) => o.value), ["2026", "2024", "2016"]);
});

test("a filter with fewer than two values is left out", () => {
  const groups = [{ id: "project", label: "Projects", entries: [entry("2024-06", ["web"]), entry("2023", [])] }];
  assert.deepStrictEqual(schema.indexFilters(groups, vocabulary).map((f) => f.id), ["year"]);
  assert.deepStrictEqual(schema.indexFilters([], vocabulary), []);
});

test("iOS and iPadOS are filtered as one platform", () => {
  assert.deepStrictEqual(schema.entryPlatforms(["ios", "ipados", "web", "design"], vocabulary), ["ios", "web"]);
  assert.deepStrictEqual(schema.entryPlatforms(["ipados"], vocabulary), ["ios"]);
  const groups = [{ id: "product", label: "Products", entries: [entry("2026", ["ipados"]), entry("2026", ["web"])] }];
  const [platform] = schema.indexFilters(groups, vocabulary);
  assert.deepStrictEqual(platform.options, [{ value: "web", label: "Web" }, { value: "ios", label: "iOS / iPadOS" }]);
});

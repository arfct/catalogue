// The index loads the Google Fonts families listed under `index_fonts` in
// catalogue.config.yml (css2 family specs, like a page's `fonts`). The list is
// empty by default, so the template itself names no typeface.
module.exports = {
  eleventyComputed: {
    fonts: (data) => data.site?.index_fonts || [],
  },
};

require("nunjucks");
const dateFilter = require('nunjucks-date-filter');

module.exports = function (eleventyConfig) {
  eleventyConfig.setServerOptions({
    middleware: [require('./scripts/member-story-dev-middleware.js')],
  });

  const keepModelTogether = require('./scripts/keep-model-together.js');
  eleventyConfig.addTransform('model-name', function (html) {
    return this.page.outputPath?.endsWith('.html') ? keepModelTogether(html) : html;
  });

  require('./scripts/hero-images.js')(eleventyConfig);

  // Passthrough copies
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy({ "node_modules/pptxgenjs/dist/pptxgen.bundle.js": "assets/js/vendor/pptxgen.bundle.js" });
  eleventyConfig.addPassthroughCopy({ "node_modules/jszip/dist/jszip.min.js": "assets/js/vendor/jszip.min.js" });
  eleventyConfig.addPassthroughCopy({ public: "." });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy("favicon.ico");
  eleventyConfig.addPassthroughCopy("sitemap.xml");

  // Watch targets
  eleventyConfig.addWatchTarget("src/assets/css/");
  eleventyConfig.addWatchTarget("src/assets/js/");

  // Date filters
  eleventyConfig.addFilter("rssDate", date => date.toUTCString());
  eleventyConfig.addFilter("readableDate", (dateObj) => {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  });

  eleventyConfig.addFilter("isoDate", (dateObj) => {
    const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    return d.toISOString();
  });

  eleventyConfig.addFilter("year", () => new Date().getFullYear());

  eleventyConfig.addGlobalData("firebase", {
    apiKey: process.env.FIREBASE_WEB_API_KEY || "",
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || "",
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || "",
    appId: process.env.FIREBASE_APP_ID || "",
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "",
  });

  eleventyConfig.addFilter("date", dateFilter);

  // Collections
  eleventyConfig.addCollection("updates", function (collectionApi) {
    return collectionApi
      .getFilteredByGlob(["src/updates/*.md", "src/updates/*.njk"])
      .sort((a, b) => b.date - a.date);
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      layouts: "_includes/layouts",
      data: "_data",
    },
    templateFormats: ["md", "njk", "html"],
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
  };
};

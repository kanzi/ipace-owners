const { Parser } = require('htmlparser2');

// Edit only visible copy, preserving source markup, URLs and form values.
const skip = new Set(['head', 'script', 'style', 'textarea', 'option', 'code', 'pre', 'svg']);

module.exports = function keepModelTogether(html) {
  let depth = 0;
  let cursor = 0;
  let result = '';
  const parser = new Parser({
    onopentag(name) {
      if (skip.has(name)) depth++;
    },
    onclosetag(name) {
      if (skip.has(name)) depth--;
    },
    ontext(text) {
      if (depth) return;
      const copy = text.replace(/\bi-pace(s)?\b/gi, model => model.replace('-', '\u2011'));
      if (copy === text) return;
      result += html.slice(cursor, parser.startIndex) + copy;
      cursor = parser.endIndex + 1;
    },
  }, { decodeEntities: false });
  parser.end(html);
  return result + html.slice(cursor);
};

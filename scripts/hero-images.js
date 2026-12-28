'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

async function variants(src, output) {
  const image = sharp(path.join('public', src));
  const { width } = await image.metadata();
  const widths = [400, 600, 828, 1080, 1440].filter(size => size < width);
  widths.push(width);
  await fs.mkdir(path.join(output, 'images/responsive'), { recursive: true });
  const candidates = [];
  for (const size of widths) {
    const url = '/images/responsive/' + path.basename(src) + '-' + size + '.webp';
    await image.clone().resize(size).webp({ quality: 80 }).toFile(path.join(output, url));
    candidates.push(url + ' ' + size + 'w');
  }
  return candidates.join(', ');
}

module.exports = function (config) {
  const pending = new Map();
  let output;
  config.on('eleventy.before', ({ dir }) => {
    output = dir.output;
    pending.clear();
  });
  config.addNunjucksAsyncFilter('heroSources', (src, done) => {
    if (!/^\/images\/[\w.-]+\.(?:jpe?g|png)$/i.test(src)) return done(null, '');
    if (!pending.has(src)) pending.set(src, variants(src, output));
    pending.get(src).then(value => done(null, value), done);
  });
};

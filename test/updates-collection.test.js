const test = require('node:test');
const assert = require('node:assert/strict');

test('built Updates listing includes Nunjucks and Markdown posts newest first', async () => {
  const { default: Eleventy } = await import('@11ty/eleventy');
  const site = new Eleventy('src', '_site', { quietMode: true });
  const pages = await site.toJSON();
  const listing = pages.find((page) => page.url === '/updates/');
  assert.ok(listing, 'Updates listing must be generated');
  const meeting = 'href="/updates/after-our-first-jlr-meeting/"';
  const december = 'href="/updates/member-progress-december-2026/"';
  const letter = pages.find(page => page.url === '/updates/christmas-open-letter-to-jlr/');
  assert.ok(letter && letter.inputPath.endsWith('/christmas-open-letter-to-jlr.md'));
  const letterPosition = listing.content.indexOf('href="' + letter.url + '"');
  assert.ok(letterPosition >= 0 && letterPosition < listing.content.indexOf(december));
  assert.match(letter.content, /Dear Jaguar Land Rover/);
  assert.match(letter.content, /H572[\s\S]*431124566[\s\S]*H576[\s\S]*£260/);
  const progress = 'href="/updates/member-progress-november-2026/"';
  const results = 'href="/updates/september-survey-results/"';
  const reminder = 'href="/updates/survey-final-straight/"';
  const olderPost = 'href="/updates/member-data-export/"';
  assert.ok(listing.content.includes(december) && listing.content.indexOf(december) < listing.content.indexOf(progress));
  const article = pages.find((page) => page.url === '/updates/member-progress-december-2026/');
  assert.ok(article);
  assert.ok(article.inputPath.endsWith('/member-progress-december-2026.md'));
  assert.equal(pages.filter((page) => page.url === article.url).length, 1);
  assert.ok(article.content.includes('href="https://find-and-update.company-information.service.gov.uk/company/17637439"'));
  assert.ok(article.content.includes('Will H572 affect me?'));
  assert.ok(article.content.includes('alpha H572 calculator'));
  assert.ok(article.content.includes('where you go or when'));
  const articleBody = article.content.match(/<article\b[^>]*>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(articleBody?.includes('href="https://github.com/kanzi/ipace-owners"'), 'the update must link to the repository independently of the footer');
  assert.ok(article.content.includes('id="how-to-help"'));
  for (const link of ['/member/account/', '/member/dashboard/', '/join/', '/member/stories/', '/']) {
    assert.ok(article.content.includes('href="' + link + '"') && pages.some((page) => page.url === link), link);
  }
  assert.ok(listing.content.includes(progress), 'member progress update must be discoverable');
  assert.ok(listing.content.includes(meeting), 'post-meeting update must be discoverable');
  assert.ok(listing.content.includes(results), 'final survey results must be discoverable');
  assert.ok(listing.content.includes(reminder), 'Nunjucks survey update must be discoverable');
  assert.ok(listing.content.includes(olderPost), 'Markdown updates must remain listed');
  assert.ok(listing.content.indexOf(progress) < listing.content.indexOf(meeting), 'November must precede September');
  assert.ok(listing.content.indexOf(meeting) < listing.content.indexOf(results), 'post-meeting update must be newest');
  assert.ok(listing.content.indexOf(results) < listing.content.indexOf(reminder), 'final results must be the newest survey update');
  assert.ok(listing.content.indexOf(reminder) < listing.content.indexOf(olderPost), 'newer update must appear first');
  assert.ok(pages.some((page) => page.url === '/updates/after-our-first-jlr-meeting/'), 'post-meeting update must have a page');
  assert.ok(pages.some((page) => page.url === '/updates/survey-final-straight/'), 'listed update must also have a page');
  assert.ok(pages.some((page) => page.url === '/updates/september-survey-results/'), 'final results page must be generated');
});

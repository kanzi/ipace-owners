const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('built Updates listing includes Nunjucks and Markdown posts newest first', async () => {
  const { default: Eleventy } = await import('@11ty/eleventy');
  const site = new Eleventy('src', '_site', { quietMode: true });
  const pages = await site.toJSON();
  const listing = pages.find((page) => page.url === '/updates/');
  assert.ok(listing, 'Updates listing must be generated');
  const feed = pages.find(page => page.url === '/updates/rss.xml').content;
  assert.match(feed, /^<\?xml/);
  assert.ok(feed.includes('<guid>https://ipace-owners.org/updates/xmas-wishes-an-open-letter-to-jlr/</guid>'));
  for (const slug of ['group-launched', 'data-collection-planned', 'methodology-published', 'dashboard-prototype']) {
    const route = '/updates/' + slug + '/';
    assert.ok(feed.includes('<guid>https://ipace-owners.org' + route + '</guid>'), slug);
    assert.ok(listing.content.includes('href="' + route + '"'), slug);
    const post = pages.find(page => page.url === route);
    assert.ok(post);
    assert.doesNotMatch(post.content, /This section is not part of the public launch/);
  }
  const historicalDashboard = pages.find(page => page.url === '/updates/dashboard-prototype/');
  assert.match(historicalDashboard.content, /illustrative/);
  assert.match(historicalDashboard.content, /href="\/evidence-dashboard\/"/);
  const dashboard = pages.find(page => page.url === '/evidence-dashboard/').content;
  assert.match(dashboard, /data-public-stat="vehiclesWithSoh"/);
  assert.match(dashboard, /data-public-distribution="model-year"/);
  assert.doesNotMatch(dashboard, /data-public-distribution="soh"|data-admin-evidence/);
  assert.doesNotMatch(pages.find(page => page.url === '/methodology/').content, /This section is not part of the public launch/);
  const listingURLs = [...listing.content.matchAll(/<a href="(\/updates\/[^"]+)">/g)].map(m => m[1]);
  const feedURLs = [...feed.matchAll(/<guid>https:\/\/ipace-owners.org(\/updates\/[^<]+)<\/guid>/g)].map(m => m[1]);
  assert.deepEqual(new Set(feedURLs), new Set(listingURLs.filter(url => url.endsWith('/'))));
  const dates = [...feed.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].map(m => Date.parse(m[1]));
  assert.ok(dates.length > 1 && dates.every((d,i) => Number.isFinite(d) && (!i || dates[i-1] >= d)));
  for (const route of ['/updates/','/in-the-press/','/admin/press/','/member-stories/']) {
    const url = route === '/updates/' ? '/updates/rss.xml' : route === '/member-stories/' ? '/api/stories.xml' : '/api/press.xml';
    const content = pages.find(page => page.url === route).content;
    assert.ok(content.includes('rel="alternate" type="application/rss+xml"'));
    assert.ok(content.includes('href="' + url + '"'));
  }
  const meeting = 'href="/updates/after-our-first-jlr-meeting/"';
  const december = 'href="/updates/member-progress-december-2026/"';
  const letter = pages.find(page => page.url === '/updates/xmas-wishes-an-open-letter-to-jlr/');
  assert.ok(letter && letter.inputPath.endsWith('/xmas-wishes-an-open-letter-to-jlr.md'));
  for (const url of ['/', letter.url, '/updates/member-experiences/']) {
    const page = pages.find(item => item.url === url);
    const picture = url === '/'
      ? page.content.replace('<source media="(prefers-reduced-motion: no-preference)" type="image/webp" srcset="/images/new-year-2027.webp">', '')
      : page.content;
    if (url === '/') assert.notEqual(picture, page.content);
    assert.match(picture, /<picture>\s*<source type="image\/webp" srcset="[^"]+828\.webp 828w[^"]+" sizes="/);
    assert.match(page.content, /<img fetchpriority="high" src="\/images\/[^"]+\.(jpg|png)"/);
    const file = page.content.match(/(\/images\/responsive\/[^ "]+-828\.webp) 828w/)[1];
    const metadata = await require('sharp')(path.join('_site', file)).metadata();
    assert.equal(metadata.width, 828);
    assert.equal(metadata.format, 'webp');
  }
  const review = pages.find(page => page.url === '/updates/year-in-review-2026/');
  assert.match(review.content, /founding member/);
  assert.ok(review.content.includes('On 17 July 2026, five members launched the campaign and the owner advocacy platform.'));
  assert.match(review.content, /over 3,500 of us[\s\S]*847[\s\S]*H570[\s\S]*H572[\s\S]*Together Stronger/);
  const animation = 'media="(prefers-reduced-motion: no-preference)" type="image/webp" srcset="/images/new-year-2027.webp"';
  assert.ok(review.content.includes(animation));
  assert.ok(review.content.includes('src="/images/new-year-2027.jpg"'));
  const hero = await require('sharp')('public/images/new-year-2027.webp', { animated: true }).metadata();
  assert.ok(hero.pages > 1);
  assert.equal(hero.loop, 0);
  assert.ok(hero.delay.reduce((sum, duration) => sum + duration, 0) <= 5000);
  assert.match(review.content, /data tsunami[\s\S]*17-character VIN[\s\S]*5%[\s\S]*2,900[\s\S]*10%/);
  assert.match(review.content, /href="\/member\/dashboard\/">Log high-voltage battery faults and other faults/);
  for (const target of ['/member/submit-vehicle-data/', '/member/account/']) {
    assert.match(review.content, new RegExp('<a class="btn btn--(?:primary|secondary)" href="' + target + '">'));
    assert.ok(pages.some(page => page.url === target));
  }
  for (const target of ['/in-the-press/', '/updates/jlr-hv-filings-around-the-globe/#from-h264-to-h572', '/updates/xmas-wishes-an-open-letter-to-jlr/#battery-recalls']) {
    assert.ok(review.content.includes('href="' + target + '"'));
    const [url, anchor] = target.split('#');
    const page = pages.find(item => item.url === url);
    assert.ok(page && (!anchor || page.content.includes('id="' + anchor + '"')));
  }
  assert.match(review.content, /100\+ members have offered to volunteer[\s\S]*scale up/);
  assert.ok(review.content.includes('href="/member/dashboard/#journey-impact-calculator"'));
  assert.match(review.content, /Tonight[\s\S]*Journey Impact Calculator[\s\S]*to all members/);
  assert.ok(feed.includes('<guid>https://ipace-owners.org' + review.url + '</guid>'));
  const reviewPosition = listing.content.indexOf('href="' + review.url + '"');
  const letterPosition = listing.content.indexOf('href="' + letter.url + '"');
  assert.ok(reviewPosition >= 0 && reviewPosition < letterPosition);
  assert.ok(letterPosition >= 0 && letterPosition < listing.content.indexOf(december));
  assert.ok(letter.content.includes('src="/images/christmas-journey-2026.jpg"'));
  assert.match(letter.content, /alt="[^"]*Warning Low Power Mode/);
  assert.match(letter.content, /I‑PACE Owners’ Advocacy Group/);
  assert.match(letter.content, /Dear Jaguar Land Rover/);
  assert.match(listing.content, /over 3,300 members/);
  assert.match(letter.content, /There are now over 3,300 members in the I‑PACE Owners’ Advocacy Group/);
  assert.match(letter.content, /interim H570 recall covered just over 29,000 cars worldwide/);
  assert.match(letter.content, /17,700 cars in the UK/);
  assert.match(letter.content, /cell manufacturing improvements were introduced before model year 2022/);
  assert.match(letter.content, /H572[\s\S]*431124566[\s\S]*EX30[\s\S]*EQA and EQB[\s\S]*H576[\s\S]*£260/);
  assert.match(letter.content, /Who pays for diagnosis\?[\s\S]*Who pays for repair\?/);
  assert.match(letter.content, /LG Energy Solution \(LGES\)/);
  assert.match(letter.content, /Stuttgart Regional Court[\s\S]*53 O 3\/26 and 53 O 27\/26/);
  assert.ok(letter.content.includes('href="https://www.legislation.gov.uk/ukpga/2015/15/section/23"'));
  assert.ok(letter.content.includes('href="https://www.legislation.gov.uk/ukpga/2015/15/section/24"'));
  assert.match(letter.content, /H484 \(UK recall R\/2024\/120\)/);
  assert.match(letter.content, /Audi e-tron recall 93U9\/93V2/);
  assert.match(letter.content, /10 years or 150,000 miles/);
  assert.match(letter.content, /KRW 78\.7 billion payment[\s\S]*KRW 103\.6 billion warranty provision/);
  assert.ok(letter.content.includes('RMISC-24V183-5930.pdf'));
  assert.match(letter.content, /£38,991\.40 and £45,664\.61/);
  assert.match(letter.content, /KRW 2\.415 trillion in group-wide warranty provisions/);
  const historyStart = letter.content.indexOf('id="battery-recalls"');
  const firstQuestion = letter.content.indexOf('<h2>1.');
  assert.ok(historyStart > 0 && firstQuestion > historyStart);
  const history = letter.content.slice(historyStart, firstQuestion);
  assert.match(history, /December 2019.*MC-10171139-0001\.pdf">H264<\/a>.*software update.*range[\s\S]*H420/);
  for (const code of ['H420', 'H441', 'H459', 'H471', 'H484', 'H570 and H571', 'H468', 'H508', 'your H572 battery safety recall']) {
    assert.ok(history.includes('>' + code + '</a>'), code + ' must link to a campaign record');
  }
  assert.match(history, /H441.*version 7.*H484.*version 8/);
  assert.match(history, /October 2020.*when the supplier first alerted/);
  assert.equal((letter.content.match(/<h2>[1-5]\./g) || []).length, 5);
  const pressPosition = letter.content.indexOf('In the press</h2>');
  const signoffPosition = letter.content.indexOf('The I‑PACE Owners’ Advocacy Group</p>');
  assert.ok(signoffPosition >= 0 && pressPosition > signoffPosition, 'press coverage follows the group sign-off');
  assert.ok(letter.content.includes('href="https://www.motor.no/aktuelt/jaguar-struper-ladingen-og-gjor-90-til-100/378419"'));
  assert.ok(letter.content.includes('href="https://www.aol.com/articles/jaguar-blocks-electric-car-drivers-060000000.html"'));
  assert.ok(letter.content.indexOf('https://www.autonext.co/news/mercedes-eqa-court-buyback-battery-fire-risk-stuttgart', pressPosition) > pressPosition, 'related legal coverage appears after sign-off');
  assert.ok(letter.content.indexOf('https://www.evcompared.co.uk/news/volvo-ex30-battery-recall/', pressPosition) > pressPosition, 'related Volvo coverage follows sign-off');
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
  const global = pages.find((page) => page.url === '/updates/jlr-hv-filings-around-the-globe/');
  assert.ok(global.content.includes('src="/images/global-battery-filings.jpg"'));
  assert.equal(global.content.split('https://ipace-owners.org/images/global-battery-filings.jpg').length, 3);
  const dayOut = pages.find((page) => page.url === '/updates/90-percent-charge-limit/');
  assert.ok(global && dayOut, 'both updated articles must be generated');
  assert.ok(listing.content.indexOf('href="' + global.url + '"') >= 0);
  assert.ok(listing.content.indexOf('href="' + global.url + '"') < listing.content.indexOf('href="' + dayOut.url + '"'));
  for (const campaign of ['H264', 'H293', 'H420', 'H441', 'H459', 'H471', 'H484', 'H514', 'H529', 'H536', 'H570', 'H571', 'H572', 'H576', 'H468', 'H508', 'H448', 'H525']) {
    assert.ok(global.content.includes(campaign), campaign + ' should appear in the longer history');
  }
  assert.ok(global.content.includes('MC-10171139-0001.pdf') && global.content.includes('MC-11013927-0001.pdf'));
  assert.ok(dayOut.content.includes('href="/updates/jlr-hv-filings-around-the-globe/#from-h264-to-h572"'));
  assert.ok(dayOut.content.includes('two illustrative journeys in InControl format'));
  assert.ok(global.content.includes('RCLRPT-24V633-5344.PDF') && global.content.includes('RCLRPT-26V067-4840.pdf'));
  assert.ok(global.content.includes('https://www.samr.gov.cn/zw/zh/art/2024/art_91efdefa93ef40c6ae09debd2dd0da4a.html'));
  assert.ok(global.content.includes('href="' + dayOut.url + '"'));
  for (const ref of ['R/2023/065', 'R/2023/154', 'R/2023/297', 'R/2023/227', 'R/2024/120', 'R/2024/034', 'R/2026/052', 'A12/01545/23', 'SR/01468/26', 'REC-006564', 'Gai-4176', 'S2026M0079V']) {
    assert.ok(global.content.includes(ref), ref + ' should appear in the global filings register');
  }
  assert.ok(article.content.includes('href="' + global.url + '"') && article.content.includes('href="' + dayOut.url + '"'));
  assert.match(dayOut.content, /84\.7 kWh[\s\S]*80\.465 kWh[\s\S]*72\.4185 kWh[\s\S]*5\.2 kWh/);
  assert.match(dayOut.content, /64\.8 kWh[\s\S]*76\.5%/);
  assert.ok(dayOut.content.includes('href="/methodology/"'));
  assert.ok(!dayOut.content.includes('href="/admin/evidence-dashboard/"'));
  assert.ok(dayOut.content.includes('href="/downloads/oxford-littlehampton.csv"'));
  assert.ok(dayOut.content.includes('Register interest in early access'));
  assert.ok(dayOut.content.includes('I want to try new member features before wider release'));
  assert.ok(dayOut.content.includes('href="/member/account/"'));
  assert.ok(dayOut.content.includes('href="/member/dashboard/#journey-impact-calculator"'));
  assert.ok(dayOut.content.includes('src="/images/seaside-journey.jpg"'));
  assert.match(dayOut.content, /What does a 90%\u00a0charge\u00a0limit mean for a\u00a0regular family\u00a0journey\?/);
  assert.ok(fs.existsSync(path.resolve(__dirname, '../public/images/seaside-journey.jpg')));
  assert.match(dayOut.content, /70\.4 kWh over 176 miles[\s\S]*first low-charge warning at 10%/);
  assert.doesNotMatch(dayOut.content, /Winchester|Brighton|care home/i);
  assert.ok(dayOut.content.includes('data-public-stat="medianReportedSoh"'));
  assert.ok(dayOut.content.includes('data-public-stat="modalReportedSoh"'));
  assert.match(dayOut.content, /314 eligible State of Health readings from 300 of the 1,735 registered cars[\s\S]*88\.5%/);
  assert.match(dayOut.content, /90% SoH[\s\S]*4\.5 miles[\s\S]*88\.5% SoH[\s\S]*7\.3 miles[\s\S]*9\.7 kWh/);
  assert.match(dayOut.content, /Low Power Mode[\s\S]*not established a universal mileage threshold/);
  assert.ok(dayOut.content.includes('MC-10187964-0001.pdf'));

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

test('model names stay together without rewriting links, metadata or input values', () => {
  const format = require('../scripts/keep-model-together.js');
  const untouched = '<head><title>I-PACE</title></head><script>"I-PACE"</script><textarea>I-PACE</textarea><option>I-PACE</option>';
  const link = '<a href="/I-PACE/" title="I-PACE">';
  assert.equal(format(untouched + link + 'I-PACE &amp; i-Paces</a>'), untouched + link + 'I‑PACE &amp; i‑Paces</a>');
});


test('fictional seaside CSV matches the worked journey and energy assumptions', () => {
  const csv = fs.readFileSync(path.resolve(__dirname, '../public/downloads/oxford-littlehampton.csv'), 'utf8');
  const legs = csv.trim().split(/\r?\n/).slice(1).map(row => row.split(','));
  assert.deepEqual(legs.map(row => row.slice(4, 8)), [['Oxford', 'Littlehampton', '88', '38'], ['Littlehampton', 'Oxford', '88', '42']]);
  const miles = legs.reduce((sum, row) => sum + Number(row[6]), 0);
  const energy = legs.reduce((sum, row) => sum + Number(row[6]) * Number(row[7]) / 100, 0);
  assert.equal(miles, 176);
  assert.equal(energy, 70.4);
  const reserveFraction = 0.1;
  const full95 = 84.7 * 0.95;
  const capped95 = full95 * 0.9;
  const capped90 = 84.7 * 0.9 * 0.9;
  assert.ok(full95 * (1-reserveFraction) >= energy && capped95 * (1-reserveFraction) < energy);
  assert.equal(Math.round((full95 - energy) / (energy / miles)), 25);
  assert.equal(Math.round((capped95 - energy) / (energy / miles)), 5);
  assert.equal((energy - capped95 * (1-reserveFraction)).toFixed(1), '5.2');
  assert.equal(((full95-energy)/full95*100).toFixed(1), '12.5');
  assert.equal(((capped95-energy)/capped95*100).toFixed(1), '2.8');
  assert.equal(((energy - capped90) / (energy / miles)).toFixed(1), '4.5');
});

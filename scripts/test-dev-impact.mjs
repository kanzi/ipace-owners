/* global DataTransfer */
import { chromium, expect } from '@playwright/test';
import { existsSync } from 'node:fs';

const origin = 'http://127.0.0.1:' + Number(process.env.IMPACT_PORT || 8090);
const executablePath = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'].find(file => file && existsSync(file));
const browser = await chromium.launch({executablePath});
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({viewport: {width, height: 900}});
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => { console.error(error.message); errors.push(error.message); });
    page.on('request', req => {
      if (new URL(req.url()).origin !== origin || req.url().includes('/api/') || req.method() !== 'GET') errors.push(req.url());
    });
    for (const route of ['/member/account', '/member/dashboard']) {
      const response = await page.request.get(origin + route + '?preview=1', {maxRedirects:0});
      expect(response.status()).toBe(302);
      expect(response.headers().location).toBe(route + '/');
    }
    for (const route of ['/admin/', '/assets/js/admin-feature-testers.js', '/member/unknown']) {
      const response = await page.request.get(origin + route, {maxRedirects:0});
      expect(response.status()).toBe(404);
      expect(response.headers().location).toBeUndefined();
    }
    // Force the member response to win the race against dashboard setup.
    if (width === 390) await page.route('**/assets/js/member-dashboard.js', async route => {
      await page.waitForSelector('[data-auth-container][data-member-data]', {state:'attached'});
      await route.continue();
    });
    await page.goto(origin + '/member/account/');
    await page.locator('[data-cookie-decline]').click();
    await page.getByRole('link', {name: 'H572 Journey Calculator'}).click();
    await expect(page.locator('#journey-files')).toBeVisible();
    const link = page.getByRole('link', {name: 'Download sample CSV'});
    expect(await link.evaluate(el => el.getClientRects().length)).toBeLessThanOrEqual(2);
    const sample = await page.request.get(origin + '/sample.csv');
    await page.locator('#journey-files').setInputFiles({name: 'sample.csv', mimeType: 'text/csv', buffer: await sample.body()});
    await expect(page.locator('[data-batches]')).toContainText('1 Feb 2025');
    const dropSample = async () => {
      const payload = await page.evaluateHandle(text => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([text], 'second.csv', {type:'text/csv'}));
        return transfer;
      }, (await sample.body()).toString() + '\n1000000000004,03/02/2025,08:00,03/02/2025,11:20,Stop,Start');
      await page.dispatchEvent('[data-drop]', 'drop', {dataTransfer: payload});
      await payload.dispose();
    };
    await dropSample();
    await expect(page.locator('[data-batches] li')).toHaveCount(2);
    await expect(page.locator('[data-read]')).toContainText('4 unique journeys');
    await expect(page.locator('[data-read]')).toContainText('3 duplicate journeys');
    await page.click('[data-file-list] summary');
    await page.getByRole('button', {name:'Remove second.csv'}).click();
    await expect(page.locator('[data-read]')).toContainText('3 unique journeys');
    await expect(page.locator('#j-health')).toHaveValue('91.2');
    await expect(page.locator('#j-health-source')).toContainText('median of 60 cars, MY2021');
    await page.click('[data-calculate]');
    await page.click('[data-edit-assumptions]');
    await page.fill('#journey-range', '200');
    await expect(page.locator('#journey-speed')).toHaveValue('30');
    await page.fill('#journey-speed', '');
    await expect(page.locator('#journey-speed')).not.toHaveAttribute('required', '');
    await page.locator('#j-health').fill('75');
    await expect(page.locator('[data-health-report]')).toContainText('67.5%');
    await expect(page.locator('[data-health-report]')).toContainText('180 mi');
    await page.selectOption('#j-basis', 'new');
    await expect(page.locator('[data-health-report]')).toContainText('135 mi');
    await page.click('[data-calculate]');
    await expect(page.locator('[data-result]')).toContainText('2 days excluded');
    await expect(page.locator('[data-save]')).toBeHidden();
    await expect(page.locator('[data-storage]')).toHaveJSProperty('open',true);
    await expect(page.locator('[data-private-save]')).toBeVisible();
    await page.click('[data-edit-assumptions]');
    await page.selectOption('#j-basis', 'current');
    await page.fill('#journey-speed', '50');
    await page.click('[data-calculate]');
    await expect(page.locator('[data-result]')).toContainText('0 of 2 driving days');
    await page.click('[data-edit-assumptions]');
    await expect(page.locator('output[for="j-daily-reserve"]')).toHaveText('10% (about 20 mi)');
    await page.fill('#j-daily-reserve','15');
    await expect(page.locator('[data-result]')).toContainText('15% left (about 30 mi)');
    await page.locator('#j-health').fill('85');
    await expect(page.locator('[data-method]')).toContainText('85% battery health');
    await expect(page.locator('[data-preview]')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('local-impact-summary'))).toBeNull();
    await page.click('[data-expand-results]');
    await page.click('[data-save]');
    await expect(page.locator('[data-status]')).toContainText('Results shared');
    expect(await page.evaluate(() => sessionStorage.getItem('local-impact-summary'))).toBeNull();
    const counts = await page.evaluate(() => sessionStorage.getItem('local-impact-counts'));
    expect(JSON.parse(counts).dailyReserve).toBe(10);
    expect(JSON.parse(counts).groups[0].trips).toBe(3);
    expect(counts).not.toMatch(/vehicle|rows|key|revision|speed|seconds/i);
    await page.click('[data-private-save]');
    await expect(page.locator('[data-saved]')).toContainText('Saved privately');
    const saved = await page.evaluate(() => sessionStorage.getItem('local-impact-summary'));
    expect(saved).not.toMatch(/sample.csv|1000000000001|01\/02\/2025|08:00|Start|Stop/);
    await page.reload();
    await dropSample();
    await expect(page.locator('[data-read]')).toContainText('3 saved · 1 new');
    await page.click('[data-calculate]');
    // Private rows do not persist assumptions. Recreate the comparison locally.
    await page.click('[data-edit-assumptions]');
    await expect(page.locator('#journey-speed')).toHaveValue('30');
    await page.fill('#journey-speed','50');
    await page.fill('#journey-range','200');
    await page.click('[data-calculate]');
    await page.click('[data-expand-results]');
    await page.fill('#j-capacity','84');
    await page.fill('#j-away','0.90');
    await page.fill('#j-home','0.10');
    await page.fill('#j-power','100');
    await expect(page.locator('#j-reserve')).toHaveValue('charge10');
    await expect(page.locator('[data-energy-headline]')).toContainText('10% of your starting charge left');
    if (process.env.IMPACT_SHOTS) await page.locator('[data-energy-settings]').screenshot({path:process.env.IMPACT_SHOTS + '/reserve' + width + '.png'});
    await page.selectOption('#j-reserve','charge20');
    await expect(page.locator('[data-impact] summary')).toHaveText('What will the 90% capacity limit mean for me?');
    await expect(page.locator('[data-energy-headline]')).toContainText('20% of your starting charge left');
    await page.selectOption('#j-reserve','20');
    await expect(page.locator('[data-energy-headline]')).toContainText('20 mi left');
    await expect(page.getByRole('table',{name:/Range left without charging/}).locator('tbody tr')).toHaveCount(5);
    await page.selectOption('#j-reserve','40');
    await expect(page.locator('[data-energy-headline]')).toContainText('40 mi left');
    await page.selectOption('#j-reserve','10');
    await expect(page.locator('[data-energy-headline]')).toContainText('10 mi left');
    await page.selectOption('#j-reserve','custom');
    await expect(page.locator('[data-save]')).toBeDisabled();
    await page.fill('#j-custom','0');
    await expect(page.locator('[data-save]')).toBeDisabled();
    await page.fill('#j-custom','5');
    await expect(page.locator('[data-energy-headline]')).toContainText('5 mi left');
    await expect(page.locator('[data-energy-headline]')).toContainText('2 new return journeys now need top-ups under the 90% cap');
    await expect(page.locator('[data-repeat]')).toContainText('Minimum extra charging time');
    await expect(page.locator('[data-repeat]')).toContainText('difference vs home');
    if (process.env.IMPACT_SHOTS) {
      await page.addStyleTag({content: '.site-header { position:static !important }'});
      for (const [name, selector] of [['batch','.journey-form'],['costs','[data-scenarios]']]) {
        await page.locator(selector).screenshot({path:process.env.IMPACT_SHOTS + '/' + name + width + '.png'});
      }
    }
    page.once('dialog', dialog => dialog.accept());

    await page.click('[data-remove]');
    await expect(page.locator('[data-saved]')).toBeEmpty();
    await page.reload();
    await expect(page.locator('#journey-files')).toBeVisible();
    await expect(page.locator('[data-saved]')).toBeEmpty();
    expect(await page.evaluate(() => sessionStorage.getItem('local-impact-summary'))).toBeNull();

    const trip = {
      startDateInUserFormat: '01/02/2025', endDateInUserFormat: '01/02/2025',
      startTimeInUserFormat: '08:00', endTimeInUserFormat: '10:00',
      tripDistance: '100', distanceUnit: 'miles', startAddress: 'Private address',
      averageEnergyConsumption: '42', averageEnergyConsumptionUnit: 'kWh/100miles'
    };
    await page.locator('#journey-files').setInputFiles({
      name: 'portal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([trip]))
    });
    await expect(page.locator('#journey-speed')).toBeHidden();
    await page.click('[data-calculate]');
    await expect(page.locator('[data-assumptions]')).toContainText('184 mi');
    await page.click('[data-edit-assumptions]');
    await page.selectOption('#journey-cap-limit', '90');
    await page.click('[data-calculate]');
    await page.click('[data-expand-results]');
    await page.click('[data-private-save]');
    await expect(page.locator('[data-saved]')).toContainText('Saved privately');
    await page.reload();
    await expect(page.locator('[data-read]')).toContainText('1 saved');
    await page.click('[data-view-saved]');
    await page.click('[data-edit-assumptions]');
    await page.fill('#journey-range', '200');
    await page.click('[data-calculate]');
    await expect(page.locator('[data-result]')).toContainText('90% cap');
    await page.click('[data-expand-results]');
    await page.fill('#j-capacity', '84');
    await expect(page.locator('[data-energy-report]')).toContainText('72%');
    expect(errors).toEqual([]);
    await page.close();
    console.log('Local calculator passed at ' + width + 'px');
  }
} finally {
  await browser.close();
}

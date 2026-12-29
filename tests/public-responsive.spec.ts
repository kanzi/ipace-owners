import { expect, test, type Page } from '@playwright/test';

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true);
}

test('the homepage navigation is usable without horizontal overflow', async ({ page }, testInfo) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: /fair/i })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Buying a used I‑PACE?' })).toBeVisible();
  await expectNoHorizontalOverflow(page);

  if (testInfo.project.name.includes('mobile')) {
    const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
    await expect(menuButton).toBeVisible();
    await menuButton.click();

    await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
    const mobileJoinLink = page.getByRole('navigation', { name: 'Mobile navigation' }).getByRole('link', { name: 'Join', exact: true });
    await expect(mobileJoinLink).toBeVisible();
    await expect(mobileJoinLink).toHaveAttribute('href', '/join/');
    await expectNoHorizontalOverflow(page);
    return;
  }

  await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
  const desktopJoinLink = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Join', exact: true });
  await expect(desktopJoinLink).toBeVisible();
  await expect(desktopJoinLink).toHaveAttribute('href', '/join/');
});

test('the member sign-in gate remains legible and usable', async ({ page }) => {
  await page.goto('/member/account/');

  await expect(page.getByRole('heading', { name: 'Sign in to view your account' })).toBeVisible();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

for (const [path, container] of [
  ['/member/account/', '[data-auth-content]'],
  ['/admin/marketing-messages/', '[data-admin-content]'],
]) {
  test('signed-out visitors see only the login gate on ' + path, async ({ page }) => {
    if (process.env.LOCAL_POLICY_TEST) {
      await page.context().route('**/*', route =>
        new URL(route.request().url()).origin === 'http://127.0.0.1:4173' ? route.continue() : route.abort()
      );
    }
    const privateRequests: string[] = [];
    page.on('request', request => {
      const pathname = new URL(request.url()).pathname;
      if (/^\/api\/(?:member-data|admin-data|admin(?:\/|$))/.test(pathname)) {
        privateRequests.push(request.method());
      }
    });
    await page.goto(path);
    const form = page.locator('[data-auth-login-gate] [data-magic-link-form]');
    await expect(form).toBeVisible();
    await expect(form).toHaveAttribute('method', /post/i);
    await expect(form).toHaveAttribute('action', '/api/send-magic-link');
    await expect(page.locator(container)).toHaveCount(1);
    await expect(page.locator(container)).toBeHidden();
    expect(privateRequests).toEqual([]);
  });
}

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

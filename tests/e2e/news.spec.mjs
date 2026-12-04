import { test, expect } from './fixtures.mjs';

test.describe('news board', () => {
  test('renders log entries, the weekly archive and the RSS link', async ({ page }) => {
    await page.goto('./news.html');
    await expect(page.getByRole('heading', { name: 'SignalDesk Dispatch' })).toBeVisible();
    await expect(page.getByText(/\d+ releases?/)).toBeVisible();
    await expect(page.locator('article, .entry, .card').filter({ hasText: /Agent|ALDERAAN|MOS EISLEY|SCARIF|[A-Z ]+, \d+ [A-Z][a-z]+ 20\d\d/i }).first()).toBeVisible();
    await page.getByRole('tab', { name: /weekly newsletter/i }).or(page.getByRole('button', { name: /weekly newsletter/i })).or(page.getByRole('link', { name: /weekly newsletter/i })).first().click();
    await expect(page.getByText(/20\d\d-W\d\d|Week \d+|week of/i).first()).toBeVisible();
    const rss = page.locator('a[href$="news.xml"]').first();
    await expect(rss).toHaveAttribute('href', /news\.xml$/);
    const res = await page.request.get('./news.xml');
    expect(res.ok()).toBeTruthy();
    expect(await res.text()).toMatch(/<rss version="2\.0"/);
    expect(page.problems).toEqual([]);
  });

  test('has no horizontal overflow', async ({ page }) => {
    await page.goto('./news.html');
    await expect(page.getByRole('heading', { name: 'SignalDesk Dispatch' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

import { test, expect, isPhone, openReader, settingsButton } from './fixtures.mjs';

test.describe('reader', () => {
  test('loads cleanly and the briefing shows stories', async ({ page }) => {
    await openReader(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Briefing' })).toBeVisible();
    expect(await page.locator('.row').count()).toBeGreaterThan(3);
    await expect(page.locator('#list-body')).not.toHaveAttribute('aria-busy', 'true');
    expect(page.problems).toEqual([]);
  });

  test('has no horizontal overflow', async ({ page }) => {
    await openReader(page);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, bw: document.body.scrollWidth }));
    expect(m.sw).toBeLessThanOrEqual(m.iw);
    expect(m.bw).toBeLessThanOrEqual(m.iw);
  });

  test('the bottom tab bar shows on phones only', async ({ page }, testInfo) => {
    await openReader(page);
    const tabbar = page.getByRole('navigation', { name: 'Sections' });
    if (isPhone(testInfo)) {
      await expect(tabbar).toBeVisible();
      await expect(tabbar.getByRole('link', { name: 'Briefing' })).toBeVisible();
      await expect(tabbar.getByRole('link', { name: 'Feeds' })).toBeVisible();
      await expect(tabbar.getByRole('link', { name: 'Listen' })).toBeVisible();
    } else {
      await expect(tabbar).toBeHidden();
    }
  });

  test('time filter changes the list header and the list', async ({ page }) => {
    await openReader(page);
    const sub = page.locator('#view-sub');
    const counts = {};
    for (const [label, header] of [['Yesterday', /Yesterday/], ['7 days', /Last 7 days/], ['30 days', /Last 30 days/], ['Today', /Today/]]) {
      const chip = page.getByRole('radio', { name: label, exact: true });
      await chip.click();
      await expect(chip).toHaveAttribute('aria-checked', 'true');
      await expect(sub).toContainText(header);
      counts[label] = await page.locator('.row').count();
    }
    expect(counts['7 days']).toBeGreaterThanOrEqual(counts.Yesterday);
    expect(counts['30 days']).toBeGreaterThanOrEqual(counts['7 days']);
    expect(counts['30 days']).toBeGreaterThan(counts.Today);
  });

  test('query tag:ai filters the list', async ({ page }, testInfo) => {
    const count = async () => Number((await page.locator('#view-sub').innerText()).match(/(\d+) stor/)?.[1] ?? 0);
    let before = 0;
    if (isPhone(testInfo)) {
      await page.goto('./#/search'); // phones keep the search box on its own tab
      await expect(page.locator('#q')).toBeVisible();
    } else {
      await openReader(page, '#/view/all');
      await page.getByRole('radio', { name: '30 days', exact: true }).click();
      await expect(page.locator('#view-sub')).toContainText(/Last 30 days/);
      before = await count();
    }
    const q = page.getByRole('searchbox', { name: /search and filter/i });
    await q.fill('tag:ai');
    await q.press('Enter');
    if (before) await expect.poll(count).toBeLessThan(before);
    else await expect(page.locator('#view-sub')).toContainText(/stories/);
    await expect(page.locator('.row').first()).toBeVisible();
    expect(await count()).toBeGreaterThan(0);
    await page.locator('.row__link').first().click();
    await expect(page.locator('.story__tags a', { hasText: /^ai$/ })).toBeVisible();
  });

  test('opening a story shows the trust panel with credibility and reasons', async ({ page }) => {
    await openReader(page);
    await page.locator('.row__link').first().click();
    const trust = page.locator('details.trust');
    await expect(trust).toBeVisible();
    if (!(await trust.evaluate((d) => d.open))) await trust.locator('summary').click();
    await expect(trust.getByText('Credibility', { exact: true })).toBeVisible();
    await expect(trust.getByRole('img', { name: /Credibility: \d+ out of 100/ })).toBeVisible();
    await expect(trust.getByRole('heading', { name: 'Why' })).toBeVisible();
    expect(await trust.locator('.trust__reasons li').count()).toBeGreaterThan(0);
    await expect(trust.getByText(/heuristics, not a verdict/)).toBeVisible();
    expect(page.problems).toEqual([]);
  });

  test('the coverage strip expands to the outlets that ran the story', async ({ page }) => {
    await openReader(page);
    const cov = page.locator('button.coverage').first();
    await expect(cov).toHaveAttribute('aria-expanded', 'false');
    await cov.click();
    await expect(cov).toHaveAttribute('aria-expanded', 'true');
    const panel = page.locator(`#${await cov.getAttribute('aria-controls')}`);
    await expect(panel).toBeVisible();
    expect(await panel.locator('a, li').count()).toBeGreaterThan(1);
  });

  test('a starred story survives a reload', async ({ page }) => {
    await openReader(page);
    await page.locator('.row__link').first().click();
    const star = page.locator('#reader-view [data-action="toggle-star"]').first();
    const title = (await page.locator('#story-title').innerText()).trim();
    const was = await star.getAttribute('aria-pressed');
    await star.click();
    await expect(star).toHaveAttribute('aria-pressed', was === 'true' ? '' : 'true');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('signaldesk:state:v1')).starred);
    expect(Object.keys(stored).length).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator('.row').first()).toBeVisible();
    const id = await page.evaluate(() => location.hash.split('/').pop());
    // flag maps store ts > 0 for "on" and -ts for a timed tombstone
    const starredNow = await page.evaluate((i) => (JSON.parse(localStorage.getItem('signaldesk:state:v1')).starred[i] || 0) > 0, id);
    expect(starredNow).toBe(was !== 'true');
    if (was !== 'true') {
      await page.goto('./#/view/starred');
      await expect(page.locator('.row__link', { hasText: title }).first()).toBeVisible();
    }
  });

  test('share sheet lists the networks and copy link works', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openReader(page);
    await page.locator('.row__link').first().click();
    const url = await page.locator('a[data-action-link="original"]').getAttribute('href');
    await page.locator('#reader-view [data-action="share"]:visible').first().click();
    const dlg = page.getByRole('dialog', { name: 'Share story' });
    await expect(dlg).toBeVisible();
    for (const n of ['X', 'Facebook', 'LinkedIn', 'Medium']) await expect(dlg.getByRole('button', { name: new RegExp(`^${n}`) })).toBeVisible();
    await dlg.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.locator('#toasts')).toContainText(/copied/i);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  });

  test('settings opens', async ({ page }) => {
    await openReader(page);
    await settingsButton(page).click();
    const dlg = page.getByRole('dialog', { name: 'Settings' });
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('heading', { name: 'Appearance' })).toBeVisible();
    await expect(dlg.getByText(/syncs automatically through/)).toBeVisible(); // container detected
    await dlg.getByRole('button', { name: 'Close' }).click();
    await expect(dlg).toBeHidden();
  });

  test('the feeds page lists folders and tags with counts', async ({ page }, testInfo) => {
    await page.goto(isPhone(testInfo) ? './#/feeds' : './');
    const rail = page.getByRole('navigation', { name: 'Feeds and views' });
    await expect(rail.getByRole('heading', { name: 'Folders' })).toBeVisible();
    await expect(rail.locator('.tree__row .nav__link').first()).toBeVisible();
    await expect(rail.getByRole('heading', { name: 'Tags' })).toBeVisible();
    expect(page.problems).toEqual([]);
  });

  test('a folder badge matches the story count in that folder view', async ({ page }, testInfo) => {
    // regression: the rail counted raw items while the list counted stories (clusters collapsed)
    await page.goto(isPhone(testInfo) ? './#/feeds' : './');
    // Sync pulls state left by earlier projects (one shared server); let it land and
    // the debounced rail re-render finish before reading any badge.
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(300);
    const rail = page.getByRole('navigation', { name: 'Feeds and views' });
    const links = rail.locator('.tree--root > .tree__item > .tree__row .nav__link');
    await expect(links.first()).toBeVisible();
    const n = await links.count();
    let checked = 0;
    for (let i = 0; i < n; i++) {
      if (isPhone(testInfo)) { await page.goto('./#/feeds'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(300); }
      const link = rail.locator('.tree--root > .tree__item > .tree__row .nav__link').nth(i);
      const badge = Number((await link.locator('.nav__count').innerText().catch(() => '0')).match(/\d+/)?.[0] ?? 0);
      if (!badge) continue;
      const name = (await link.locator('.nav__label').innerText()).trim();
      await link.click();
      await expect(page.locator('#view-title')).toHaveText(name);
      await expect(page.locator('#view-sub')).toContainText(/stor/);
      const unread = Number((await page.locator('#view-sub').innerText()).match(/(\d+) unread/)?.[1] ?? 0);
      expect(unread, `folder ${i}`).toBe(badge);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });
});

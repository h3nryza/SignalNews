import { test, expect, isPhone } from './fixtures.mjs';

async function openBuilder(page) {
  await page.goto('./builder.html');
  await expect(page.getByRole('textbox', { name: /Paste a link/ })).toBeVisible();
}

test.describe('builder', () => {
  test('loads feeds.yaml as valid', async ({ page }, testInfo) => {
    await openBuilder(page);
    if (isPhone(testInfo)) await page.getByRole('button', { name: 'Preview' }).click();
    const out = page.locator('#output');
    await expect(out.getByText('Valid', { exact: true })).toBeVisible();
    await expect(out).toContainText('settings:');
    expect(page.problems).toEqual([]);
  });

  test('pasting @veritasium detects YouTube and the YAML preview updates', async ({ page }, testInfo) => {
    await openBuilder(page);
    const box = page.getByRole('textbox', { name: /Paste a link/ });
    await box.fill('@veritasium');
    await expect(page.getByText('Detected').first()).toBeVisible();
    await expect(page.getByText(/YouTube/i).first()).toBeVisible();
    const add = page.getByRole('button', { name: /^Add/ }).first();
    await add.click();
    if (isPhone(testInfo)) await page.getByRole('button', { name: 'Preview' }).click();
    await expect(page.locator('#output')).toContainText(/veritasium/i);
  });

  test('OPML export downloads a file', async ({ page }, testInfo) => {
    await openBuilder(page);
    if (isPhone(testInfo)) await page.getByRole('button', { name: 'Preview' }).click();
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export OPML' }).click(),
    ]);
    expect(dl.suggestedFilename()).toMatch(/\.opml$/);
    const text = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8');
    expect(text).toMatch(/<opml/);
    expect((text.match(/<outline/g) || []).length).toBeGreaterThan(10);
  });
});

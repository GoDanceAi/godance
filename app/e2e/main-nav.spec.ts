import { MODELS, mockEstimates, serveMedia } from './generation';
import { mainNav } from './main-nav';
import { expect, test } from './mock-api';
import type { Page } from '@playwright/test';
import { serveRecipes } from './user-recipes';

const stored = (page: Page) => page.evaluate(() => localStorage.getItem('gd-menu-collapsed'));

// The main menu (components/Layout.tsx): a column on the left whose sections
// cascade their pages below them; below the lg breakpoint, a drawer.

test.describe('the main menu', () => {
  test('every section starts open; one closed stays closed, until one of its pages is shown', async ({ page, api }) => {
    await api.signIn();
    serveRecipes(api, []);
    await page.goto('/dashboard');

    let nav = await mainNav(page);
    const create = nav.getByRole('button', { name: 'Create', exact: true });
    const library = nav.getByRole('button', { name: 'Library', exact: true });
    for (const section of ['Create', 'Library', 'Developer tools', 'Account']) {
      await expect(nav.getByRole('button', { name: section, exact: true })).toHaveAttribute('aria-expanded', 'true');
    }
    // With every section open the browser keeps nothing.
    expect(await stored(page)).toBeNull();

    await create.click();
    await expect(create).toHaveAttribute('aria-expanded', 'false');
    await expect(nav.getByRole('link', { name: 'Image Studio' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Chat' })).toHaveCount(0);
    await library.click();
    await expect(nav.getByRole('link', { name: 'Batches' })).toHaveCount(0);
    // Closing a section goes nowhere.
    await expect(page).toHaveURL('/dashboard');

    // Remembered across a reload.
    expect(JSON.parse((await stored(page)) ?? '[]')).toEqual(['Create', 'Library']);
    await page.reload();
    nav = await mainNav(page);
    await expect(create).toHaveAttribute('aria-expanded', 'false');
    await expect(library).toHaveAttribute('aria-expanded', 'false');
    await expect(nav.getByRole('link', { name: 'API keys' })).toBeVisible();

    // Opened again by hand, or by showing one of its pages.
    await create.click();
    await expect(nav.getByRole('link', { name: 'Image Studio' })).toHaveAttribute('href', '/create/image');
    await page.goto('/recipes');
    nav = await mainNav(page);
    await expect(library).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link', { name: 'Recipes', exact: true })).toHaveAttribute('aria-current', 'page');
    // All open again: nothing kept.
    await expect.poll(() => stored(page)).toBeNull();
  });

  test('below the lg breakpoint it is a drawer: Menu opens it, and Escape, Close, the backdrop or a link close it', async ({ page, api }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await api.signIn();
    api.on('GET', '/v1/models', { json: MODELS });
    mockEstimates(api);
    await serveMedia(page);
    await page.goto('/dashboard');

    const nav = page.getByRole('navigation', { name: 'Main', exact: true });
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await expect(nav).toBeHidden();

    // Opened, the first link has the focus; Escape gives it back to Menu.
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link', { name: 'Dashboard' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(nav).toBeHidden();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();

    await menu.click();
    await page.getByRole('button', { name: 'Close menu' }).click();
    await expect(nav).toBeHidden();

    // The backdrop is the part of the screen beside the drawer.
    await menu.click();
    await page.mouse.click(700, 450);
    await expect(nav).toBeHidden();

    await menu.click();
    await nav.getByRole('link', { name: 'History' }).click();
    await expect(page).toHaveURL('/history');
    await expect(nav).toBeHidden();
    // Nothing overflows the page sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test('from the lg breakpoint up it is a column beside the page, with no Menu button', async ({ page, api }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await api.signIn();
    await page.goto('/dashboard');

    const nav = page.getByRole('navigation', { name: 'Main', exact: true });
    await expect(nav.getByRole('link', { name: 'Dashboard' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeHidden();
    const menuBox = await nav.boundingBox();
    const mainBox = await page.getByRole('main').boundingBox();
    expect(menuBox && mainBox && menuBox.x + menuBox.width <= mainBox.x).toBe(true);
  });
});

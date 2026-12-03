import type { Locator, Page } from '@playwright/test';

// The main menu is a column on the left from Tailwind's lg breakpoint up, and
// below it a drawer behind the header's Menu button (components/Layout.tsx).
const LG = 1024;
const narrow = (page: Page) => (page.viewportSize()?.width ?? LG) < LG;
const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true });

/** The main navigation, with the drawer opened first where the menu is one. */
export async function mainNav(page: Page): Promise<Locator> {
  if (narrow(page) && (await menuButton(page).getAttribute('aria-expanded')) !== 'true') {
    await menuButton(page).click();
  }
  return page.getByRole('navigation', { name: 'Main', exact: true });
}

/** Closes the drawer, where the menu is one, so the page under it can be used again. */
export async function closeMainNav(page: Page): Promise<void> {
  if (narrow(page) && (await menuButton(page).getAttribute('aria-expanded')) === 'true') {
    await page.keyboard.press('Escape');
  }
}

// The dialogs checked by dialogsFit.ts: how to open each on today's web (home or an editor) with real or test content.
import type { Page } from 'playwright-core';
import { extraScenes } from './dialogsExtraScenes';

export interface Scene {
  id: string;
  /** Opens the dialog on a freshly loaded page. */
  open: (page: Page) => Promise<void>;
  /** Hash route to load first (default home). */
  route?: string;
  /** Extra wait after opening, ms. */
  settle?: number;
  /** A full-screen viewer in fixed paper colors (the print shop): certify the theme on the page behind it, before it opens. */
  themeFirst?: boolean;
}

/** The desk is the default interface: switch to today's web (home). */
async function web(page: Page): Promise<void> {
  if (await page.getByText('Too retro').isVisible()) await page.getByText('Too retro').click({ timeout: 8000 });
  await page.waitForSelector('.topbar', { timeout: 15000 });
}

async function moreMenu(page: Page, item: string | RegExp): Promise<void> {
  await web(page);
  await page.locator('.topbar-more > summary').click({ timeout: 8000 });
  await page.locator('.topbar-more .topbar-menu').getByText(item).first().click({ timeout: 8000 });
}

const menuScene = (id: string, item: string | RegExp): Scene => ({ id, open: (p) => moreMenu(p, item) });

/** Open a game action and, for an asynchronous dialog, wait for its content. */
const homeButton = (id: string, label: string | RegExp, ready?: string): Scene => ({
  id,
  route: '/#/game/cd:nebula',
  open: async (p) => {
    await web(p);
    await p.waitForTimeout(1500);
    await p.getByRole('button', { name: label }).first().click({ timeout: 8000 });
    if (ready) await p.locator(ready).waitFor({ state: 'visible' });
  },
});

/** A button on the home page's Starters tab (the How do I…? questions, How it works). */
const startersButton = (id: string, label: string | RegExp, unhide?: string): Scene => ({
  id,
  open: async (p) => {
    await web(p);
    await p.getByRole('tab', { name: /Starters/ }).click({ timeout: 8000 });
    await p.waitForTimeout(1500);
    // How it works is hidden while Getting started fits inline (a wide window, 844x390 included); show it so its dialog can be measured
    if (unhide) await p.evaluate((sel) => document.querySelectorAll<HTMLElement>(sel).forEach((b) => (b.hidden = false)), unhide);
    await p.getByRole('button', { name: label }).first().click({ timeout: 8000 });
    if (id === 'how-do-i') {
      const question = p
        .locator('dialog[open] .hdi-list li')
        .filter({ has: p.locator('.hdi-q:visible') })
        .first();
      // Stop at once when the dialog says its questions failed, rather than after the 8 s wait
      const failed = p.locator('dialog[open] [role=alert]').filter({ hasText: 'The questions could not be loaded.' });
      const play = question.getByRole('button', { name: /^Play this level:/ });
      await play.or(failed).first().waitFor({ timeout: 8000 });
      if (await failed.isVisible()) throw new Error('How do I…? shows “The questions could not be loaded.”');
    }
  },
});

/** Makes a starter game (the New game dialog's "Ready to play") and waits for its editor. */
async function newProject(page: Page): Promise<void> {
  await web(page);
  await page.getByText('+ New game').first().click();
  await page.getByText('Ready to play').click();
  await page.waitForSelector('text=Optimize', { timeout: 30000 });
}

/** A button on the new game's Tools tab. */
const toolButton = (id: string, label: string | RegExp): Scene => ({
  id,
  open: async (p) => {
    await newProject(p);
    await p.getByRole('tab', { name: 'Tools' }).click({ timeout: 8000 });
    await p.getByRole('button', { name: label }).first().click({ timeout: 8000 });
  },
});

export const scenes: Scene[] = [
  ...extraScenes,
  {
    id: 'desk-machine-settings',
    route: '/#/desk',
    open: async (p) => {
      await p.getByRole('button', { name: /^Machine settings/ }).click({ timeout: 15000 });
    },
  },
  {
    id: 'optimize',
    open: async (p) => {
      await newProject(p);
      // at some window sizes (1280x600) the First steps panel covers the Optimize button
      const closeSteps = p.getByRole('button', { name: 'Close First steps' });
      if (await closeSteps.isVisible()) await closeSteps.click();
      await p
        .getByRole('button', { name: /Optimize/ })
        .first()
        .click({ timeout: 8000 });
    },
  },
  toolButton('before-you-upload', /Open the checklist/),
  toolButton('check-every-file', /Check every file/),
  toolButton('make-walkthrough', /Make one/),
  {
    id: 'keyboard-shortcuts',
    open: async (p) => {
      await newProject(p);
      await p.keyboard.press('Shift+Slash');
    },
  },
  {
    id: 'quick-open',
    open: async (p) => {
      await newProject(p);
      await p.keyboard.press('Control+p');
    },
  },
  {
    // the map editor's Generate dialog, on a new game's map with no roles set (its Missing roles panel open: the tallest case)
    id: 'generate-layout',
    open: async (p) => {
      await newProject(p);
      const id = new URL(p.url()).hash.split('/')[2];
      await p.evaluate((h) => (location.hash = h), `#/p/${id}/mygame.map`);
      await p.getByRole('button', { name: /Generate/ }).click({ timeout: 15000 });
      await p.waitForSelector('.gen-dialog', { timeout: 8000 });
    },
  },
  {
    id: 'generate-platform',
    open: async (p) => {
      await newProject(p);
      const id = new URL(p.url()).hash.split('/')[2];
      await p.evaluate((h) => (location.hash = h), `#/p/${id}/mygame.map`);
      await p.getByRole('button', { name: /Generate/ }).click({ timeout: 15000 });
      await p.waitForSelector('.gen-dialog', { timeout: 8000 });
      await p.locator('.gen-dialog select[aria-label="Kind of layout"]').selectOption('platform');
    },
  },
  menuScene('sound-and-tour', /Sound and tour/),
  menuScene('ai-setup', /AI setup/),
  menuScene('backup-restore', /Back up/),
  menuScene('play-offline', /Play offline/),
  homeButton('download', 'Download'),
  homeButton('saves-and-scores', /Saves/, '.sv-dialog[open] .sv-nav button[aria-current="true"]'),
  homeButton('walkthrough', 'Walkthrough'),
  startersButton('how-do-i', /How do I/),
  startersButton('how-it-works', /How it works/, '.lib-how'),
  startersButton('transcript', /^Transcript$/),
  {
    id: 'transcript-honors',
    open: async (p) => {
      await web(p);
      await p.getByRole('tab', { name: /Starters/ }).click({ timeout: 8000 });
      await p.waitForTimeout(1500);
      await p
        .getByRole('button', { name: /^Transcript$/ })
        .first()
        .click({ timeout: 8000 });
      await p.getByRole('tab', { name: 'Honors' }).click({ timeout: 8000 });
    },
  },
  {
    id: 'new-game',
    open: async (p) => {
      await web(p);
      await p.getByText('+ New game').first().click();
    },
  },
];

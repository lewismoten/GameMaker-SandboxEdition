// A menu can fit the viewport while an ancestor clips an individual item.
import { expect, it } from 'vitest';
import { launch } from './perfLib';
import { measureMenu } from './menusFitMeasure';

it('reports only the middle item when an ancestor clips its center', async () => {
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`
      <style>
        header { width: 100px }
        nav { width: 200px }
        button { display: block; width: 80px }
        .middle { margin-left: auto }
      </style>
      <header><nav>
        <button>First</button><button class="middle"><span>Middle</span></button><button>Last</button>
      </nav></header>
    `);
    expect(await measureMenu(page, 'nav')).toEqual([]);
    await page.addStyleTag({ content: 'header { overflow: clip }' });
    expect(await measureMenu(page, 'nav')).toEqual(['item "Middle" is unreachable']);
  } finally {
    await browser.close();
  }
}, 30_000);

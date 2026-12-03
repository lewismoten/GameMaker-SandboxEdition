// The Privacy page (#/privacy): what this site keeps on the device, how to clear it, what is
// sent and when. Written to match the code; privacyData.ts and privacy.test.ts keep it so.
import './privacy.css';
import { h, clear } from '../editor/core/ui';
import { PRODUCT } from '../edition';
import { LOCAL_KEYS, type SectionId } from '../backup/inventory';
import { KEPT, DATABASES, CACHE_NAMES } from './privacyData';

const SECTION_ORDER = Object.keys(LOCAL_KEYS) as SectionId[];

/** The page into `el`. */
export function renderPrivacy(el: HTMLElement): void {
  const ext = { target: '_blank', rel: 'noopener' };
  const main = h(
    'main',
    { class: 'privacy-page' },
    h('p', { class: 'privacy-back' }, h('a', { href: '#/' }, '← All games')),
    h('h1', null, 'Privacy'),
    h(
      'p',
      { class: 'lead' },
      `${PRODUCT} does not track you. There are no accounts, no cookies, no analytics, no ads and no counters of any kind, and nothing you do here is reported to anyone. It is safe for children to use.`,
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-kept' },
      h('h2', { id: 'privacy-kept' }, 'What stays on this device'),
      h('p', null, 'Everything below lives in this browser on this device. It never leaves unless you export it yourself.'),
      h('ul', null, ...SECTION_ORDER.map((id) => h('li', null, KEPT[id]))),
      h('p', null, 'Databases (what a browser’s developer tools list):'),
      h('ul', null, ...Object.entries(DATABASES).map(([name, what]) => h('li', null, h('code', null, name), `: ${what}`))),
      h(
        'p',
        null,
        'On your first visit, the published site installs a small offline helper (a service worker). It keeps a copy of the site’s own pages and files that you load, so they still work offline, and Play offline adds the larger copy you choose. Both are in the browser’s cache storage (named ',
        h('code', null, CACHE_NAMES.join(', ')),
        ').',
      ),
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-clear' },
      h('h2', { id: 'privacy-clear' }, 'How to clear it'),
      h(
        'ul',
        null,
        h(
          'li',
          null,
          'In Settings, use Back up / restore to save the sections you choose, including My games for games you made or copied. The backup leaves out imported games and player page saves. Keep the original files for imported games and export your saves separately from the player page.',
        ),
        h(
          'li',
          null,
          'In your browser’s settings, find “site data” or “cookies and site data”, look for this site and choose Clear or Delete. That removes all of the above, and the offline copy.',
        ),
        h('li', null, 'A private or incognito window keeps nothing after you close it.'),
      ),
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-sent' },
      h('h2', { id: 'privacy-sent' }, 'What is sent, and when'),
      h(
        'p',
        null,
        'Playing, making games, the desk and the Library all run in your browser. The site asks its own server only for its pages, pictures, sounds and game files, the way any web page does.',
      ),
      h(
        'p',
        null,
        'If something breaks, the site shows a notice with a Copy error details button. The details (the message, where in the site’s own code it happened, the build, the page, the browser’s name and the screen size) are copied to your clipboard only when you press it, and are never sent anywhere.',
      ),
      h('p', null, 'Only these reach anywhere else, and all but the community game pictures only when you ask:'),
      h(
        'ul',
        null,
        h(
          'li',
          null,
          h('strong', null, 'Your own AI. '),
          'If you set up the Assistant, your messages, and the parts of your game the Assistant reads to answer, go to the address you typed, such as a model on your own computer or an OpenAI-style service you chose. The key goes only there. Opening AI setup asks the address in its box for a list of models, which sends none of your messages or games; nothing else is sent until you save it and send something. Forget in AI setup removes the address and key.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'Videos. '),
          'A Library video loads from YouTube (youtube-nocookie.com) only after you press Play, a chapter or a time. YouTube then sees the visit, as on any site that embeds it.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'A game from a link. '),
          'If a link asks this site to open a game from another address, the site asks you first, then downloads that game. It sends no cookies or sign-ins with the request. If another site’s page sends the game itself, that page is told only whether the game was kept or why not (such as that you chose not to open it).',
        ),
        h(
          'li',
          null,
          h('strong', null, 'Community game pictures. '),
          'A listed community game on the home page shows a preview picture that loads from the creator’s own website, so that site sees the visit. The game itself is not downloaded until you open it.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'An AI tool on this computer. '),
          'If you press “Use an AI tool on this computer instead (MCP)…” and enter its pairing code, the open game is shared with that program over a connection to the address you typed (meant to be on this computer).',
        ),
        h(
          'li',
          null,
          h('strong', null, 'The browser’s own AI agent. '),
          'In a browser with an AI agent built in (WebMCP), ticking “Offer these tools to it” in the Assistant lets that agent read the open game and, unless the Assistant is set to read-only, change it. What the agent does with it is up to the browser’s maker.',
        ),
        h('li', null, h('strong', null, 'Links you click. '), 'Links to GitHub, YouTube and other sites open their pages, which have their own rules.'),
      ),
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-more' },
      h('h2', { id: 'privacy-more' }, 'More'),
      h(
        'p',
        null,
        'The site’s code is open, so all of this can be checked: ',
        h('a', { href: 'https://github.com/lewismoten/GameMaker-SandboxEdition', ...ext }, 'Source on GitHub'),
        '. Questions go there as an issue.',
      ),
    ),
  );
  clear(el, main);
}

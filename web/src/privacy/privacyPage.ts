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
      `${PRODUCT} does not track you. Children can play and make games without signing up. The site uses no cookies, ads, visitor counters or analytics.`,
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-kept' },
      h('h2', { id: 'privacy-kept' }, 'What stays on this device'),
      h(
        'p',
        null,
        'This browser keeps settings in local storage and games and saves in databases on this device. You can export a copy. If you use an AI with your game, see “What is sent, and when” below.',
      ),
      h('ul', null, ...SECTION_ORDER.map((id) => h('li', null, KEPT[id]))),
      h(
        'p',
        null,
        'This tab also remembers copied map pieces and files, a few tabs and switches, and text from Assistant chats, including replies and tool results. Closing the tab clears its session storage.',
      ),
      h('p', null, 'Databases (what a browser’s developer tools list):'),
      h('ul', null, ...Object.entries(DATABASES).map(([name, what]) => h('li', null, h('code', null, name), `: ${what}`))),
      h(
        'p',
        null,
        'On your first visit, the published site installs a small offline helper (a service worker). It keeps copies of many of the site’s own pages and files as you load them, so they may still work offline, though loading something once does not promise it will be there offline. Play offline adds the larger copy you choose. Both are in the browser’s cache storage (named ',
        h('code', null, CACHE_NAMES.join(', ')),
        '). An exported web app keeps its own offline files where you run it, in ',
        h('code', null, 'gamemaker-export:<encoded app URL>:<version>'),
        '.',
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
          'In your browser’s settings, find “site data” or “cookies and site data”, look for this site and choose Clear or Delete. This clears its games, settings and offline copy. For a player hosted on another site, clear that site’s data there.',
        ),
        h('li', null, 'In private browsing, the browser clears site data when you close the last private window. Files you downloaded stay on your device.'),
      ),
    ),
    h(
      'section',
      { 'aria-labelledby': 'privacy-sent' },
      h('h2', { id: 'privacy-sent' }, 'What is sent, and when'),
      h(
        'p',
        null,
        'Playing and editing happen in your browser. Like any web host, the server receives requests for pages and files, including pictures, sounds and games. If a page address includes a link to a game to import after ?open=, the server receives that link as part of the address. After #/open?url=, the link stays in your browser and is not sent to the server. Either way, once you agree, your browser fetches the game from wherever it is.',
      ),
      h(
        'p',
        null,
        'If something breaks, the site shows a notice with a Copy error details button. The details (the message, where in the site’s own code it happened, the build, the page, the browser’s name and the screen size) are copied to your clipboard only when you press it, and are never sent anywhere.',
      ),
      h('p', null, 'Here is when another site or program can receive something.'),
      h(
        'ul',
        null,
        h(
          'li',
          null,
          h('strong', null, 'Your own AI. '),
          'Opening AI setup, switching providers or pressing List models asks the address shown for its model list. If the key box has a key, the request includes it, even before Save. Test connection can also ask about the selected model or send a short test message. These checks send no chat history or game files. When you ask the Assistant for help, that service receives your messages and the game details its tools read, including pictures when enabled. Forget removes the saved AI setup from this browser.',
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
          'If a link asks this site to import a game, it asks you before downloading and sends no cookies or sign-ins with the request. If another page sends the files directly, it gets a ready message with the file limits, then the game title and file count on success, or a reason if opening fails. The separate web player loads a selected game from the folder in its host’s game list, which can be on another site.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'Community game pictures. '),
          'When a community game has a preview picture, the home page loads it from the creator’s website automatically. That site sees the picture request. Opening the game or choosing its archive loads the game from its host.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'An AI tool on this computer. '),
          'If you enter the port and pairing code and press Connect in the MCP panel, the editor sends the code and this site’s address to the tool on this computer. Once paired, it shares what game is open and the results of tools the program runs.',
        ),
        h(
          'li',
          null,
          h('strong', null, 'The browser’s own AI agent. '),
          'In a browser with an AI agent built in (WebMCP), ticking “Offer these tools to it” in the Assistant lets that agent read the open game and, unless the Assistant is set to read-only, change it. What the agent does with it is up to the browser’s maker.',
        ),
        h('li', null, h('strong', null, 'Links you click. '), 'Links to GitHub, YouTube and other sites open their pages, which have their own rules.'),
        h(
          'li',
          null,
          h('strong', null, 'Desk phone voices. '),
          'If a recorded line cannot play while online, the desk can ask your browser to speak the words. Some browser voices use an online speech service.',
        ),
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

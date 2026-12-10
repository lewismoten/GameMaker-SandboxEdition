// Credits, "The people": Lewis's part and the cast who appear as themselves (their pictures are
// the cast page's, public/cast/<id>.png); and, lower on the page, "AI tools and models": each
// AI tool and what it made, as NOTICE.md and the games' own credits say.
import { h } from '../editor/core/ui';
import { section, ext, thumb } from './section';
import { NOTICE_URL } from '../edition';
import { CAST, type CastMember } from '../cast/castData';

/**
 * One AI tool on one line (its name, maker and what it made, in short), opening to the whole
 * story; the tools take a few rows until someone wants the detail.
 */
const tool = (name: string, maker: string, short: string, made: string, story?: Parameters<typeof h>[2]) =>
  h(
    'li',
    null,
    h(
      'details',
      { class: 'credits-tool' },
      h('summary', null, h('b', null, name), ' ', h('span', { class: 'card-meta' }, maker), h('span', { class: 'credits-tool-short' }, short)),
      h('p', null, made),
      story ? h('p', null, story) : null,
    ),
  );

/** Who appears as themselves, as the cast page shows them (public/cast/<id>.png). */
const SELVES = ['teddy', 'gwinn', 'leo', 'chez'];
const member = (id: string) => CAST.find((m) => m.id === id)!;
const portrait = (m: CastMember) =>
  thumb(`./cast/${m.id}.png`, m.art.alt, [h('b', null, m.name), h('br'), m.role], `#/cast?who=${m.id}`, [m.art.width, m.art.height]);

/** Each AI tool and model, and what it made. */
export function aiToolsSection(): HTMLElement {
  return section(
    'credits-ai',
    'AI tools and models',
    'Which tools made what, directed by Lewis.',
    h(
      'ul',
      { class: 'credits-tools' },
      tool(
        'Claude Opus 5.5',
        'Anthropic',
        'The web port and Sandbox games.',
        'The web port and the original Sandbox games: code, levels, art, sounds, FM music and text, directed by Lewis.',
        'It ported the 1994 desk and today’s editor and player from the original C source; drew the title and cover art of the Bard games that came without any; composed the music of Certified Rat Tickler, The Great Dairy Reckoning of 3:17 A.M. and Shakespeare in Sweatpants; ray traced the “Made with Game-Maker: Sandbox Edition” card new games can open with; made the desk’s Doc Leo black-light poster from two of Lewis’s photos, over many rounds of his corrections; wrote The Ultimate Owner’s Guide; drew the desk’s props in code (the game pad, the speakers and their sound card switch, the mugs and the mouse pads); and wrote and laid out TURBO BUTTON, the site’s 1990s game magazine.',
      ),
      tool(
        'Claude Sonnet 5.5',
        'Anthropic',
        'Games, guides, kits and art courses.',
        'From October 30, 2026, Claude Opus 5.5 hands focused jobs to helper agents running Claude Sonnet 5.5, starting with the guided tour’s “What’s in the box” chapter and fixes to the game builds, directed by Lewis.',
        'Its later work includes the Starter and Special games, the seven art courses and their figures, Snowbound’s Plowed Street box, In The Year 2000!’s Teleport-A-Phone cryptex, Tune-Up’s paper THE\u00a0CHEZ, and Wrong Number’s animated die fold viewer. Existing game artwork and pixel fonts keep their credits.',
      ),
      tool(
        'Claude Fable 5.2',
        'Anthropic',
        'Camera logging and review findings.',
        'Wrote the camera log that reads the screen’s real position from the engine during a bot run, directed by Lewis. Claude Sonnet 5.5 finished it with a test and documentation.',
        'It also found stale scene-load figures and an incomplete release note, which OpenAI Codex corrected. NOTICE.md records those contributions.',
      ),
      tool(
        'Claude Haiku 5.5',
        'Anthropic',
        'Small background chores in Claude Code.',
        'Runs inside Claude Code for small background chores from November 7, 2026, directed by Lewis. Nothing it made ships.',
      ),
      tool(
        'OpenAI Codex',
        'OpenAI · GPT-6.0, GPT-6.1 Sol, GPT-5.6 Terra, GPT-6 Astra, GPT-6.1 Terra, GPT-6.2 Astra',
        'Editor features and the npm packages.',
        'Lewis uses Codex through Visual Studio Code. From October 27 to 30, 2026, it added editor, map, palette and Integrator features, achievements, the piggy bank, the hint line, the BBS callback signup and per-game ZIPs, rebalanced the scores of seven games, and extracted the npm engine, archive and tools packages from this fork’s TypeScript source, directed by Lewis.',
        'GPT-6.0 and GPT-6.1 Sol made most of it; GPT-6 Astra then made the continuous course maps and the hint line, and GPT-5.6 Terra the score balancing, the piggy bank and the last map and palette touches. That October work made no new levels, art, music or story text for the games. Later work with OpenAI Codex GPT-6.1 Sol includes Rain on the Path’s rain and puddle art, lessons and original FM music, and Slow Computers’ crowd and cave revisions. Later credits also name GPT-6.1 Terra for offline-dialog fixes and GPT-6.2 Astra for desk keyboard fixes and regression tests. NOTICE.md records the individual contributions.',
      ),
      tool(
        'Hermes Agent',
        'Runs Claude Opus 5.5 and OpenAI Codex models',
        'Focused development and documentation jobs.',
        'Lewis also uses Hermes Agent to run focused jobs with Claude Opus 5.5 and OpenAI Codex models. Its contributions include source documentation reviews, editor loading boundaries, DOS installation support and regression checks.',
        'NOTICE.md records the individual contributions. Existing artwork and source material keep their credits.',
      ),
      tool(
        'ChatGPT',
        'OpenAI',
        'Lyrics, Library text and generated art.',
        'The Bard songs’ lyrics and monologues, shaped from Lewis’s prompts; and the Library livestream’s description, chapters and title, written from its transcript.',
        'ChatGPT’s image generation painted the repository’s social-preview desk scene from Lewis’s prompt and the site’s renders, and made the Pocket Player’s hand art from his prompts and shaping. Claude adapted and finished those pieces as NOTICE.md describes.',
      ),
      tool(
        'Riffusion',
        'now Google Flow Music',
        'The Bard songs’ recordings and covers.',
        'Song recordings, vocals and covers. Later called Producer.ai (Mustard Seed Hustle’s animated cover). Free-plan audio is non-commercial.',
        [
          'One service under three names: Riffusion renamed itself Producer.ai, and Google bought it and made it Google Flow Music. Lewis pays for it now and made the animated covers on a paid plan, but every recording was made on the free plan, whose terms allow “personal, non-commercial uses” only, so the voice clips are not MIT licensed. ',
          ext(NOTICE_URL, 'NOTICE.md'),
          ' lists them.',
        ],
      ),
      tool(
        'DeepAI',
        'paid commercial plan',
        'A logo and a poster.',
        'The Bard of Bizarre’s rooster logo and the desk’s “Moten Snow-to-Software Operations” poster.',
      ),
      tool(
        'ChatGPT-6.1 Sol',
        'OpenAI',
        'Reviews, now and then.',
        'Reviews of the fork, TURBO BUTTON and the games’ content, now and then, which Lewis brings back as notes.',
      ),
      tool(
        'Google Gemini 3',
        'Google',
        'A sounding board for ideas.',
        'A sounding board for ideas: 1990s nostalgia and Lewis’s memories, home-office supplies of the time, how the CMF music format worked, what came in a 1990s software box, how a save editor might look, and getting more out of a game. It drew the ASCII-art can in LUNCHMEAT’s flood on The Sofa.',
      ),
      tool(
        'Pocket TTS',
        'Kyutai · CC BY 4.0',
        'Tour and phone voices cloned from voice samples.',
        'The guided tour’s voices cloned from Lewis’s own recordings, with his consent: Doc Leo’s, Joe’s, teenage Lewie’s, Watt’s and Professor Fiddlesticks’ (and Teddy’s when he talks); and, from other voice samples, Dad, the Movie Line and the Hint Giant (from the “Scroobie” sample, lower and slower) on the desk’s wall phone. Old Mossback’s spoken line in The Mountain Moved Next Door also uses Pocket TTS, in a cloned voice. Runs on the developer’s computer.',
        'Kyutai’s model, in vlapky’s ONNX conversion (pocket-tts-onnx), run by a script ported from vlapky’s pocket-tts-js (MIT) with Microsoft’s ONNX Runtime (MIT). Its built-in voices are never used; only the clips it makes ship.',
      ),
      tool(
        'Kokoro',
        'hexgrad · Apache-2.0',
        'Tour and phone voices from its stock ones.',
        'Voices in the guided tour from Kokoro’s stock ones: Gwinn’s (“Sky”, pitched up), Dex Dynamo’s (“Puck”), Inspector Ada Penn’s (“Emma”) and Courier Max’s (“Michael”), and most of the callers on the desk’s wall phone (Mom, Grandma, Jenny, Linda, Gus, the 911 dispatcher, the time and weather lines and the answering machines). Runs on the developer’s computer.',
        'Kokoro-82M in the ONNX Community’s conversion, run by kokoro-js (Apache-2.0) with Hugging Face’s Transformers.js (Apache-2.0), the phonemizer package (Apache-2.0) and Microsoft’s ONNX Runtime (MIT). Only the clips it makes ship.',
      ),
      tool(
        'Whisper',
        'OpenAI · MIT License',
        'Word timings, voice checks and video transcripts.',
        'Word timings for cutting the voice clips, and a check that every line of the guided tour’s voices can be understood: Whisper listens to each clip and any whose words come out wrong is spoken again (npm run voice:check). It also makes Library video transcripts from audio; the Library labels those transcripts as made with Whisper speech recognition. Runs on the developer’s computer; only the resulting text and timing data ship.',
      ),
    ),
    h('p', { class: 'muted' }, 'None of these tools’ code is used in the site or the games.'),
  );
}

/** Lewis, and the cast who appear as themselves. */
export function peopleSection(): HTMLElement {
  return section(
    'credits-people',
    'The people',
    'The person behind all of it, and the cast who appear as themselves.',
    h(
      'div',
      { class: 'credits-people-row' },
      h(
        'div',
        null,
        h('h3', { id: 'credits-lewis' }, 'Lewis Moten'),
        h(
          'div',
          { class: 'credits-person' },
          portrait(member('lewis')),
          h(
            'ul',
            { class: 'credits-list' },
            h(
              'li',
              null,
              'Lewis “Lewie” Moten III made this fork, directed the port and every game, and played each as it came together. His feedback shaped them.',
            ),
            h(
              'li',
              null,
              'Many games are drawn from ',
              ext('https://lewismoten.com/', 'his blog writing'),
              ', his photos, and his interests, experiences and hobbies.',
            ),
            h(
              'li',
              null,
              'KEEP IT BRIEF! is his 100 Word Stories, written for Laurence Simon’s weekly challenge on the ',
              ext('https://oneadayuntilthedayidie.com/', '100 Word Stories Podcast'),
              '. Laurence and the podcast’s writers and listeners chose the topics: each week’s winner picks the next one.',
            ),
            h('li', null, 'The Bard of Bizarre is his: the songs’ and monologues’ prompts, and the Doc Leo and THE\u00a0CHEZ photos.'),
            h(
              'li',
              null,
              'The photos on the BBSes are his, except one shot of him holding Teddy in front of THE\u00a0CHEZ, taken by Nicky Foster, and one of him beside George Washington, taken by Todd Jones (see Pictures on the BBS, below).',
            ),
            h('li', null, 'The Sandbox BBS is named after the board he ran in Pittsburgh in the 1990s.'),
          ),
        ),
      ),
      h(
        'div',
        null,
        h('h3', { id: 'credits-cast' }, 'Appearing as themselves'),
        h('div', { class: 'credits-thumbs credits-cast' }, ...SELVES.map((id) => portrait(member(id)))),
        h('p', null, h('a', { href: '#/cast' }, 'Meet the whole cast →')),
      ),
    ),
  );
}

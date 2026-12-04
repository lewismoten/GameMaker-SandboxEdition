// The tour's Library chapter: Mystery Robot Joe, KEEP IT BRIEF!'s night librarian, says what
// the shelves hold while teenage Lewie (Snowbound) runs to each part. Checked against
// library/libraryPage.ts, shelf.ts, siteShelf.ts, printShelf.ts and walkShelf.ts.
import type { Chapter } from '../steps';

/** A card on the shelves by its title (the name under its picture). */
const card = (title: string, label: string) => ({ label, css: '.lib-spine-btn', text: title });

export const libraryChapter: Chapter = {
  id: 'library',
  title: 'The Library',
  place: 'Library',
  page: 'library',
  hash: '#/library',
  ready: '.lib-o-stacks',
  actor: 'lewie',
  speaker: 'joe',
  music: 'briefLibrary',
  steps: [
    {
      id: 'library-hello',
      action: 'enter',
      actor: 'joe',
      say: 'Good evening. I’m Joe, the night librarian. Everything on these shelves is to read, print or watch.',
      sound: 'shhh',
    },
    {
      id: 'library-lewie',
      action: 'enter',
      speaker: 'lewie',
      say: 'Hi, I’m Lewie! I shoveled a lot of snow to buy Game-Maker. All the paper from the game boxes is here.',
      sound: 'flutter',
    },
    {
      id: 'library-sort',
      action: 'point',
      target: { label: 'the card catalog', css: '.lib-o-catalog' },
      say: 'Open the card catalog to sort the shelves by game, or by type: every manual together, every map together.',
    },
    {
      id: 'library-pick',
      action: 'point',
      target: { label: 'the card catalog', css: '.lib-o-catalog' },
      say: 'Each drawer in the card catalog is one game, or one kind. Pull one open to see just that shelf.',
    },
    {
      id: 'library-count',
      action: 'point',
      actor: 'joe',
      target: { label: 'the stacks', css: '.lib-o-stacks' },
      say: 'The stacks hold everything on these shelves. I counted them too. Twice.',
    },
    {
      id: 'library-card',
      action: 'point',
      target: {
        label: 'the first manual on the shelves',
        css: '.lib-stacks .lib-card',
        in: { label: 'the stacks', by: '.lib-o-stacks', shown: '.lib-stacks', close: '.modal .modal-close' },
      },
      go: { hash: '#/library?by=type&only=manual', ready: '.lib-o-stacks' },
      say: 'Each card opens its piece on screen: a manual, a hint book, a map, a key card. Most can be printed, too.',
      sound: 'ding',
    },
    {
      id: 'library-print',
      action: 'point',
      target: card('Disk labels', 'a Disk labels card'),
      go: { hash: '#/library?by=type&only=labels', ready: '.lib-o-stacks' },
      say: 'Disk labels and retail boxes open in the print shop, with lines to cut and fold along.',
      optional: true,
    },
    {
      id: 'library-walkthrough',
      action: 'point',
      target: card('Walkthrough', 'a Walkthrough card'),
      go: { hash: '#/library?by=type&only=walkthrough', ready: '.lib-o-stacks' },
      say: 'Every game’s walkthrough is here too, played start to finish. Its length is on the card.',
      optional: true,
    },
    {
      id: 'library-tv',
      action: 'point',
      target: { label: 'the TV on the AV cart', css: '.lib-o-tv' },
      go: { hash: '#/library', ready: '.lib-o-tv' },
      say: 'The TV on the AV cart plays the videos and walkthroughs.',
      optional: true,
    },
    {
      id: 'library-magazine',
      action: 'point',
      target: card('TURBO BUTTON', 'the TURBO BUTTON card'),
      go: { hash: '#/library?by=type&only=magazine', ready: '.lib-o-stacks' },
      say: 'TURBO BUTTON is the shareware gamer’s monthly: news, reviews, hints and every game.',
      sound: 'flutter',
      optional: true,
    },
    {
      id: 'library-guide',
      action: 'point',
      target: card('The Guide', 'the Guide card'),
      go: { hash: '#/library?by=type&only=guide', ready: '.lib-o-stacks' },
      say: 'The Guide and the help for Mac, Windows and Linux are shelved here as well.',
      optional: true,
    },
    {
      id: 'library-bye',
      action: 'exit',
      actor: 'joe',
      say: 'Please return every word to its book. Exactly one hundred at a time.',
      sound: 'shhh',
    },
  ],
};

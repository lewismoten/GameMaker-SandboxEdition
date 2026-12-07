// Check the warnings for level titles cut short in DOS menus and maps.
import { describe, expect, it } from 'vitest';
import { ADVTYPE, STARTTYPE, emptyScene } from '@lewismoten/gamemaker-sandbox-engine/formats/game';
import { cutLevelNames, describeCutLevelNames } from './levelNames';

const scene = (desc: string, gametype = ADVTYPE) => Object.assign(emptyScene(gametype), { desc });
// Titles as tuneup's and carl's walkthrough.json give them, and the 19-character names their disks hold.
const texts = [
  'Level 3: The Timing Beat, the straight verse',
  'Level 3: The Timing Beat, the syncopated verse',
  'Level 3: The Timing Beat, the double-time verse',
  'Level 5: Carl Has Seen Things',
  "Where's the Remote?!",
  'Silentium Ridentium is a whole name followed by more words.',
];

describe('cut level names', () => {
  it('warns for each of three like-named levels and says they look the same', () => {
    const cuts = cutLevelNames('tuneup.gam', [scene('Tune-Up', STARTTYPE), ...Array.from({ length: 3 }, () => scene('The Timing Beat, th'))], texts);
    expect(cuts.map((c) => c.scene)).toEqual([1, 2, 3]);
    expect(describeCutLevelNames(cuts)).toEqual([
      'tuneup.gam scenes 1, 2, 3: "The Timing Beat, the double-time verse" is 38 characters, "The Timing Beat, the straight verse" is 35 characters, ' +
        '"The Timing Beat, the syncopated verse" is 37 characters; only the first 19 show in menus and maps ("The Timing Beat, th"). ' +
        '3 levels show the same "The Timing Beat, th".',
    ]);
  });
  it('warns for a name cut mid-word', () => {
    expect(describeCutLevelNames(cutLevelNames('carl.gam', [scene('Carl Has Seen Thing')], texts))).toEqual([
      'carl.gam scene 0: "Carl Has Seen Things" is 20 characters; only the first 19 show in menus and maps ("Carl Has Seen Thing").',
    ]);
  });
  it('warns when only closing punctuation is lost', () => {
    expect(cutLevelNames('remote.gam', [scene("Where's the Remote?")], texts).map((c) => c.titles)).toEqual([["Where's the Remote?!"]]);
  });
  it('stays quiet for names that fit, whole 19-letter names and the start scene', () => {
    expect(cutLevelNames('x.gam', [scene('Carl Has Seen Thing', STARTTYPE), scene('Silentium Ridentium'), scene('The Timing Beat')], texts)).toEqual([]);
  });
});

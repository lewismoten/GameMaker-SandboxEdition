// What the level check reports: a finding says what is wrong (or worth a second look), where, how
// much it matters, why players mind, and which part of The Ultimate Owner's Guide explains it. Each check has an id
// here with its guide section, so the panel, the badges and the upload checklist agree. A check
// marked `taste` measures a design preference, not a fault, so its words ask rather than rule.

type Severity = 'error' | 'warning' | 'info';

/** A chapter of The Ultimate Owner's Guide (manual/ultimate/plan.ts ids) and a heading in it. */
export interface GuideRef {
  chapter:
    | 'palettes'
    | 'craft'
    | 'levels'
    | 'upload'
    | 'testing'
    | 'sounds'
    | 'actors'
    | 'blocks'
    | 'logic'
    | 'scenes'
    | 'show'
    | 'tricks'
    | 'check'
    | 'players'
    | 'limits';
  section: string;
}

interface Where {
  /** The scene (its number in the .gam file). */
  scene?: number;
  /** The map file and a cell on it (y * 100 + x). */
  map?: string;
  cell?: number;
  /** More cells of the same finding (a stuck area, every place a block is used). */
  cells?: number[];
  /** A block in a block set (.bbl or .mbl). */
  block?: { file: string; n: number };
  /** A monster in a .mon file. */
  monster?: { file: string; n: number };
  /** A sound slot in a .snd file. */
  sound?: { file: string; n: number };
  /** A whole file (a character, a text screen). */
  file?: string;
  /** One of the scene's links (its index, 0 for the Integrator's link 1). */
  link?: number;
}

/** A one-click suggestion the panel can offer for a finding (generators/*.ts). */
type FixId =
  | 'ladder'
  | 'fill-hazard'
  | 'outline-monster'
  | 'key-sign'
  | 'open-gap'
  | 'shorten-cycle'
  | 'spread-healing'
  | 'landmark'
  | 'no-soltop'
  | 'dos-ascii'
  | 'drop-link'
  | 'speaker-sound';

export interface Finding {
  check: CheckId;
  severity: Severity;
  /** One line: what is wrong, here. */
  title: string;
  /** Extra facts (numbers measured). */
  detail?: string;
  where: Where;
  fix?: FixId;
  /** A repeated automatic link was traced (older reports only tracked the scene). */
  linkCycle?: true;
}

interface CheckInfo {
  name: string;
  /** Why players mind, in one line. */
  why: string;
  guide: GuideRef;
  /**
   * A design preference rather than a fact: a measure many games do well to follow, which a
   * game can break on purpose (a swarm, a one-off surprise, a maze meant to confuse). The panel
   * calls its warnings suggestions and offers “That’s on purpose” to dismiss one.
   */
  taste?: true;
  /**
   * A proven failure, not a judgment: when this check reports an error (a file the game needs that isn't there,
   * a link that can never fire, a number past what PLAYGAME keeps), it will fail for players, so the panel offers
   * no way to dismiss it. See checkClass.ts for the reason each check is classed as it is.
   */
  hard?: true;
}

const L = (section: string): GuideRef => ({ chapter: 'levels', section });
const C = (section: string): GuideRef => ({ chapter: 'craft', section });
const P = (section: string): GuideRef => ({ chapter: 'players', section });
/** The link checks' section. */
const LINKS: GuideRef = { chapter: 'scenes', section: 'Links that misfire' };
/** The solid-monster push checks' section. */
const G: GuideRef = { chapter: 'limits', section: 'The wall glitch' };

export const CHECKS = {
  stuck: { hard: true, name: 'Stuck spots', why: 'A player who can’t go on or go back has to start over, and few will.', guide: L('Never trap the player') },
  unreachable: {
    name: 'Out of reach',
    why: 'Players may not find a way to this prize; if it is a secret, dismiss this.',
    guide: L('Everything on the map has a job'),
  },
  'prize-in-view': {
    name: 'Prizes in view but out of reach',
    why: 'A prize the screen shows that no way leads to reads as a cruel joke: players spend lives trying for it.',
    guide: L('Everything on the map has a job'),
  },
  'link-unreached': {
    name: 'Exits never reached',
    why: 'Players may not be able to reach this link; if that is on purpose, dismiss this.',
    guide: L('Never trap the player'),
  },
  'blind-drop': {
    name: 'Blind drops',
    why: 'A fall faster than the view, or to a landing off screen, is more guess than choice. A leap of faith the game has taught can be fun.',
    taste: true,
    guide: L('Look before you leap'),
  },
  'hazard-landing': {
    name: 'Hazard landings',
    why: 'A long fall onto something that hurts punishes a jump the player couldn’t aim.',
    guide: L('Look before you leap'),
  },
  'hazard-art': {
    name: 'Hazard art smaller than its cell',
    why: 'A block hurts through its whole cell, so thin spikes hurt the hero in thin air.',
    guide: L('Hazards that hit where they are drawn'),
  },
  opposites: { name: 'Opposite blocks side by side', why: 'One tap too many takes the hero the wrong way with no warning.', guide: L('Opposites apart') },
  'hurt-lock': {
    hard: true,
    name: 'Hurts that hold',
    why: 'Something that holds the hero while it hurts drains a life with no way to dodge.',
    guide: L('Danger players can see'),
  },
  'push-edge': {
    name: 'Solid monsters on the map’s edge',
    why: 'A solid monster on the top or bottom row can push the hero over the edge of the map: he comes out on the far side, often stuck in a wall, and the view races round after him.',
    guide: G,
  },
  'push-gap': {
    name: 'Solid monsters that shove into walls',
    why: 'A solid monster puts the hero next to it without looking for walls, so one whose path ends against a block shoves a hero in the gap inside it, where he sticks.',
    guide: G,
  },
  'push-squeeze': {
    name: 'Solid monsters that close in',
    why: 'Caught between two solid monsters, the hero is popped out of the gap the other way, into the ceiling or the floor if one is there. Two that never meet with the hero between can be fine.',
    taste: true,
    guide: G,
  },
  'solid-hurt': {
    name: 'Solid monsters that hurt',
    why: 'A solid hazard pushes the hero as it hurts him: it can sink him into the floor or pin him to a wall. One he can pass through is usually fairer; a solid one can be right for a boss you stand on.',
    taste: true,
    guide: G,
  },
  'link-shadow': {
    hard: true,
    name: 'Two links on one cell',
    why: 'PLAYGAME takes the first link on a cell the hero touches, so a second link there never fires, and wherever it leads may never be seen.',
    guide: LINKS,
  },
  'start-on-link': {
    name: 'Scenes that start on a link',
    why: 'A hero who comes in standing on a link leaves on the first tick: the scene never plays, and a card meant to be read flashes by.',
    guide: LINKS,
  },
  'link-corner': {
    name: 'Links left at the corner',
    why: 'A link nobody placed sits at (0, 0). Where that corner is open, a player who wanders into it is whisked off to another level.',
    guide: LINKS,
  },
  'link-solid': {
    name: 'Links and landings in walls',
    why: 'A link inside a block solid on every side can never be touched, and a hero who lands inside one is stuck in the wall.',
    guide: LINKS,
  },
  'off-map': {
    hard: true,
    name: 'Links off the map',
    why: 'The hero is always on one of the map’s 100 × 100 cells, so a link off it never fires, and a landing spot off it reads past the map.',
    guide: LINKS,
  },
  'won-route': {
    hard: true,
    name: 'No way to the won screen',
    why: 'If no chain of links leads from the start to the game won scene, nobody can finish the game, however well they play.',
    guide: LINKS,
  },
  'missing-file': {
    hard: true,
    name: 'Files a level needs',
    why: 'PLAYGAME stops at a scene whose files it can’t find, so nobody gets past it.',
    guide: { chapter: 'testing', section: 'A play-test checklist' },
  },
  'voc-missing': {
    name: 'Sounds whose digital sound is missing',
    why: 'With a Sound Blaster, a sound that names a digital sound file the game doesn’t have plays nothing, and cuts off the sound before it.',
    guide: { chapter: 'sounds', section: 'Two sounds in every slot' },
  },
  'voc-size': {
    name: 'Sounds over 64 KB',
    why: 'PLAYGAME loads a whole digital sound with a 16-bit size (SOUNDC.C PlaySbVocFile), so a sound of 64 KB or more is likely to play nothing or cut off in DOS. The web player plays it either way.',
    guide: { chapter: 'sounds', section: 'Two sounds in every slot' },
  },
  'voc-stutter': {
    name: 'Sounds that may stutter on slower PCs',
    why: 'PLAYGAME reads a whole digital sound from disk while the game waits, so a long sound stalls play on a slow PC, and one played on a block touched for several ticks is cut and restarted. Estimates, not measurements.',
    guide: { chapter: 'sounds', section: 'Two sounds in every slot' },
  },
  'out-of-range': {
    hard: true,
    name: 'Blocks and monsters that aren’t there',
    why: 'A number past the end of a block set or the counters makes DOS read stray memory; a monster from an empty slot never appears.',
    guide: { chapter: 'blocks', section: 'The 150-block budget' },
  },
  'speed-cap': {
    name: 'Moves over the speed limit',
    why: 'PLAYGAME moves the hero at most 11 pixels a tick, so a bigger step goes less far than it says and a jump drawn to clear a gap falls short.',
    guide: C('A hero who feels right'),
  },
  'every-tick': {
    name: 'Scores or heals every tick',
    why: 'Standing still to farm points or health breaks the game’s balance.',
    guide: { chapter: 'tricks', section: 'Cameos that say hello once' },
  },
  counters: {
    hard: true,
    name: 'Counters that run out',
    why: 'Running out of breath, keys or faith before the gate that needs them is a trap.',
    guide: { chapter: 'logic', section: 'Counters, Gates and Puzzles' },
  },
  telegraph: {
    name: 'Hazards that look safe',
    why: 'A hazard drawn in the colors of safe ground is hard to spot the first time. A trick floor can be fun if the game plays fair with it.',
    taste: true,
    guide: L('Danger players can see'),
  },
  footing: {
    name: 'Floors and walls that look alike',
    why: 'Players stand on what looks like floor and walk round what looks like wall. A block you fall through that looks solid feels like a trick; a fair secret door is fine when the game hints at it.',
    taste: true,
    guide: L('Footing you can trust'),
  },
  mechanics: {
    name: 'Mechanics used once',
    why: 'A mechanic that comes back with a twist often lands better than one used once, plainly; a one-off can still be a fine surprise.',
    taste: true,
    guide: L('Teach, test, twist'),
  },
  maze: {
    name: 'Mazes',
    why: 'A maze where every passage looks the same can turn choosing into guessing. Some mazes are meant to confuse; is this one?',
    guide: L('Mazes with a compass'),
    taste: true,
  },
  waits: {
    name: 'Long waits',
    why: 'Standing still for a lift or a timed block can feel like waiting, not playing. A pause can build tension; is this one meant?',
    guide: L('Waiting is not a challenge'),
    taste: true,
  },
  density: {
    name: 'Crowded screens',
    why: 'Two or three foes at once is usually plenty to read; a crowd can be hard to read. A swarm can be the point of a level, though.',
    guide: C('Fair enemies'),
    taste: true,
  },
  speed: {
    name: 'Enemies faster than the hero',
    why: 'A foe much faster than the hero is hard to escape, and often learned only by dying. A clear, readable path makes it fair.',
    taste: true,
    guide: L('Everything on the map has a job'),
  },
  'start-threat': {
    name: 'A threat at the start',
    why: 'A level that hurts before the player has moved may feel unfair to some players; a moment to look around helps. A boss that meets the hero at the door can be the point.',
    taste: true,
    guide: P('A safe start'),
  },
  lookalike: {
    name: 'Scenery that looks like a prize',
    why: 'Players try to grab anything drawn like a prize; one that gives nothing reads as a bug. A decoy can be a fair joke, once.',
    taste: true,
    guide: P('Scenery that looks collectable'),
  },
  'tap-twice': {
    name: 'A tap that moves twice',
    why: 'PLAYGAME plays a sequence again while its key is down, and an “Always finish” step reads a key let go only during its first frame, so a short first frame moves the hero twice for one press.',
    taste: true,
    guide: P('A tap is not a hold'),
  },
  'teach-first': {
    name: 'Keys taught at the start',
    why: 'A key needed to grab, use or fight that nothing near the start names is a key many players never find; few read the instructions first.',
    taste: true,
    guide: P('Teach the controls in the first room'),
  },
  'one-way': {
    name: 'One-way spots',
    why: 'A move the hero can’t undo (a drop, a door that shuts) surprises a player who wanted to look back. A chute everyone can see is one-way is fine.',
    taste: true,
    guide: P('Ways back, and no softlocks'),
  },
  softlock: {
    name: 'Things left behind',
    why: 'Going on without something a later part needs, with no way back for it, leaves the player unable to finish; they find out only at the end.',
    guide: P('Ways back, and no softlocks'),
  },
  steady: {
    name: 'Slower hands',
    why: 'The bot presses keys to the tick. A part that needs two keys at once or a split-second change can stop a player with slower hands.',
    taste: true,
    guide: P('Designing for slower hands'),
  },
  fli: {
    name: 'Animations DOS can’t play',
    why: 'RSD’s player garbles an animation chunk too big for its memory and a line of 128 changes, and crashes on an all-black chunk.',
    guide: { chapter: 'limits', section: 'Animations and DOS memory' },
  },
  chasers: {
    name: 'Chasers that never let go',
    why: 'A monster that chases forever turns a level into a race. Is that the idea? A lifetime or a slower chase gives players a breather.',
    guide: C('Fair enemies'),
    taste: true,
  },
  births: {
    name: 'Births that never rest',
    why: 'A birth block that keeps giving birth can flood the screen. A wave to survive can be the point; is it here?',
    guide: C('Fair enemies'),
    taste: true,
  },
  contrast: {
    name: 'Hard-to-see monsters',
    why: 'An enemy the color of the scenery can hit players who never saw it. Camouflage can be a fair trick when the game hints at it.',
    guide: C('Fair enemies'),
    taste: true,
  },
  sounds: {
    name: 'Loud or long frequent sounds',
    why: 'A sound heard a hundred times usually wears best short and soft; a long one can be a signature, if it stays welcome.',
    guide: C('Polish that players notice'),
    taste: true,
  },
  controls: {
    name: 'Keys never taught',
    why: 'A key the game never shows is a key many players never find. A hidden key can be a secret, if that is the plan.',
    guide: L('Controls the level teaches'),
    taste: true,
  },
  'help-keys': {
    name: 'Help that names the wrong keys',
    why: 'Players press the keys the help names. A key nothing uses may look like a mistake to players, and the real key may go unfound.',
    guide: { chapter: 'show', section: 'Instructions players read' },
  },
  'text-contrast': {
    name: 'Text that’s hard to read',
    why: 'PLAYGAME draws text in the picture’s nearest deep purple. Over a dark or busy patch, players can’t read the goal or the keys, and skip the screen.',
    guide: { chapter: 'show', section: 'Text screens and slide shows' },
  },
  'color-zero': {
    name: 'A color 0 that isn’t black',
    why: 'PLAYGAME clears the high-score name prompt and the F-key screens to color 0, then writes on them in the nearest red and blue: on a gray or bright color 0 those words can be hard to read.',
    guide: { chapter: 'palettes', section: 'Color 0 is the background' },
  },
  'color-roles': {
    name: 'Colors reserved for another kind of art',
    why: 'This project reserved palette ranges for characters, monsters and backgrounds. A block drawing with another kind’s color is easy to miss: a later palette change meant for one kind recolors it too.',
    taste: true,
    guide: { chapter: 'palettes', section: 'How a block knows its colors' },
  },
  'dos-chars': {
    name: 'Characters DOS can’t draw',
    why: 'In DOS the player draws in-game words from the PC’s built-in font, which stops at character 127: accented letters, symbols and box lines come out as scribbles.',
    guide: { chapter: 'show', section: 'Text screens and slide shows' },
  },
  reach: {
    name: 'Keys out of reach',
    why: 'A key the hand has to leave its place for is often pressed late. Fine for a rare key; is this one needed in the thick of play?',
    taste: true,
    guide: C('Keys under the hands'),
  },
  response: {
    name: 'Slow keys',
    why: 'A key that waits before it answers may seem not to respond. A wind-up can suit a heavy move; is the wait meant?',
    guide: L('Controls the level teaches'),
    taste: true,
  },
  facing: {
    name: 'Facing the way it walks',
    why: 'A hero who slides sideways facing the player can look like a corner was cut. Something drawn the same from every side is fine.',
    taste: true,
    guide: C('Face the way you walk'),
  },
  'hero-speed': {
    name: 'Hero speed',
    why: 'A slow walk can make levels drag, an uneven one feel slippery and a jump cut off in mid-air feel odd, unless the weight is the point.',
    guide: C('A hero who feels right'),
    taste: true,
  },
  curve: {
    name: 'Difficulty curve',
    why: 'Most games ask a little more each level. One that only gets easier can lose players, unless a gentle wind-down is the plan.',
    taste: true,
    guide: C('A difficulty curve, not a cliff'),
  },
  checkpoints: {
    name: 'Long scenes',
    why: 'A death starts the scene over, so a long scene costs a lot each time. Long can be right for a finale; is this one meant?',
    taste: true,
    guide: C('A difficulty curve, not a cliff'),
  },
  'start-values': {
    name: 'Starting values PLAYGAME ignores',
    why: 'PLAYGAME takes hit points, lives, counters and the inventory from the first scene’s character only. A hero chosen later who “starts with more” doesn’t, and players notice the promise broken.',
    guide: { chapter: 'logic', section: 'The counters' },
  },
  'blank-idle': {
    name: 'A hero with no standing picture',
    why: 'With no Idle frames PLAYGAME shows character block 0 whenever the hero stands still, so he flickers into the wrong picture or vanishes.',
    guide: { chapter: 'actors', section: 'The hero’s own tricks' },
  },
  'shot-prize': {
    name: 'Shots that destroy prizes',
    why: 'A stronger monster kills a weaker one it touches, so a shot fired at an enemy can blow away the prize beside it, sometimes the one the level needs.',
    guide: L('Everything on the map has a job'),
  },
  'fake-exit': {
    name: 'Doors that lead nowhere',
    why: 'A block drawn like the level’s exits that isn’t one sends players round in circles, and they stop trusting the real doors. A fair secret is fine, once.',
    taste: true,
    guide: L('Footing you can trust'),
  },
  'hidden-exit': {
    name: 'Exits the player can’t see',
    why: 'A link on plain wallpaper or floor ends the level when a player wanders onto it, and a player looking for the way out has nothing to find. A door, sign or arrow shows where to go.',
    taste: true,
    guide: L('Footing you can trust'),
  },
  music: {
    name: 'Levels without music',
    why: 'A level with no song, or one DOS won’t play, is silent. Quiet can set a mood; players may take it for a problem.',
    guide: C('Polish that players notice'),
  },
  untitled: {
    name: 'Game name on the menu',
    why: 'The first scene’s name is the game’s name on its menu. “UnTitled” there is the first thing a player reads.',
    taste: true,
    guide: C('Polish that players notice'),
  },
  flashing: {
    name: 'Flashing',
    why: 'Light and dark swapping more than three times a second over much of the screen can bring on seizures in some players.',
    guide: C('Polish that players notice'),
  },
  stakes: {
    name: 'Lives to spare',
    why: 'With many lives a death costs nothing, and the danger stops mattering. A few lives keep each death worth avoiding.',
    taste: true,
    guide: C('A difficulty curve, not a cliff'),
  },
  'help-length': {
    name: 'Long instructions or story',
    why: 'Most players read a page or three, then skip. Help that runs on hides the goal and the keys among everything else.',
    taste: true,
    guide: { chapter: 'show', section: 'Instructions players read' },
  },
  ending: {
    name: 'Ending and screens',
    why: 'Players may expect a won screen, credits or instructions; if it ends without them on purpose, dismiss this.',
    guide: L('An ending, not an ad'),
  },
  variety: {
    name: 'Variety',
    why: 'Something new every level or two keeps a game lively; one look all the way through can be a style of its own.',
    guide: C('Variety'),
    taste: true,
  },
  coverage: {
    name: 'How far the check got',
    why: 'Parts the bot didn’t reach in time weren’t checked.',
    guide: { chapter: 'testing', section: 'A play-test checklist' },
  },
} satisfies Record<string, CheckInfo>;

export type CheckId = keyof typeof CHECKS;

/** The pace the Level check's Slower hands plays at unless told another: ms between key changes. */
export const STEADY_MS = 300;

/** Identifies an ordinary playtest failure in a Slower hands report, including saved reports. */
export const STEADY_PLAYTEST_FAILURE = 'The ordinary playtest failed before the comparison could run.';

/** A saved comparison with no ordinary route records missing coverage. */
export const STEADY_NO_ROUTE = 'Slower hands were not checked here: no route was found';

/** How the panel and badges name a finding: a taste check's warning is a suggestion. */
export type Kind = Severity | 'suggestion';

/**
 * A finding the author may keep as a design choice: one from a taste check, except a Slower hands
 * finding that says the ordinary playtest failed or supplied no route for a comparison.
 */
export const isTaste = (f: Pick<Finding, 'check' | 'detail' | 'title'>): boolean =>
  !!(CHECKS[f.check] as CheckInfo).taste && !(f.check === 'steady' && (f.detail?.startsWith(STEADY_PLAYTEST_FAILURE) || f.title === STEADY_NO_ROUTE));

export const kindOf = (f: Pick<Finding, 'check' | 'severity' | 'detail' | 'title'>): Kind =>
  f.severity === 'warning' && isTaste(f) ? 'suggestion' : f.severity;

/** A finding that will fail for players: a hard check at error severity. It can be fixed but not dismissed. */
export const isHard = (f: Pick<Finding, 'check' | 'severity' | 'linkCycle'>): boolean =>
  f.severity === 'error' && (!!(CHECKS[f.check] as CheckInfo).hard || (f.check === 'start-on-link' && f.linkCycle === true));

const SEVERITY_ORDER: Record<Severity, number> = { error: 0, warning: 1, info: 2 };

/** Findings sorted worst first, then by check. */
export function sortFindings(list: Finding[]): Finding[] {
  return [...list].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.check.localeCompare(b.check) || Number(isHard(b)) - Number(isHard(a)),
  );
}

/** "(12, 40)" for a map cell. */
export const at = (cell: number) => `(${cell % 100}, ${Math.floor(cell / 100)})`;

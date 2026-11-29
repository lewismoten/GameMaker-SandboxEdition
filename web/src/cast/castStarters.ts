// Kit and the Starter helpers, with appearances divided by each game's leading explorer.
import { STARTER_HEROES } from '../project/starterHeroes';
import type { CastGame, CastMember } from './castTypes';

export const STARTERS: CastMember[] = [
  {
    id: 'kit',
    name: 'Kit',
    role: 'The Starters’ first explorer, in a teal beanie',
    hi: 'Hi! Jump with Space, climb with Up. Nobody minds if you fall; I do it all the time.',
    art: {
      game: 'first-steps',
      width: 20,
      height: 40,
      alt: 'Kit, a small cheerful kid in a teal knit beanie with a white pom-pom, an orange hoodie with a pocket and drawstrings, gray pants and white sneakers',
    },
    bio: 'A small, cheerful explorer in a teal knit beanie with a white pom-pom, an orange hoodie with a pocket and drawstrings, gray pants and white sneakers. Kit walks, jumps, falls, climbs ladders (seen from behind), digs with a little shovel, tosses a star and cheers when a level is done. Seen from above, Kit walks in four directions. A bump only hurts a little. Kit leads the first Starter of every group and their own three; eight helpers in other colors lead the rest, in the same blocks, so what you learn from one carries to the next.',
    appears: [
      { game: 'first-steps', as: 'learns to walk, jump and climb' },
      { game: 'rain', as: 'walks a rainy path, watches splashes and puddles, then sees the same map in storm colors' },
      { game: 'keys-and-doors', as: 'finds a silver key for each locked door' },
      { game: 'meet-the-monsters', as: 'meets the gumdrops, the buzzer and the snail' },
      { game: 'room-to-room', as: 'walks through doors from room to room' },
      { game: 'coins-and-score', as: 'collects coins and gems, and finds a heart for a life' },
      { game: 'watch-your-step', as: 'learns that spikes hurt once and a pool costs a life' },
      { game: 'power-up', as: 'grabs a star for high jumps and sneakers for speed' },
      { game: 'throw-it', as: 'throws a friendly star that pops gumdrops' },
      { game: 'health-and-hearts', as: 'counts hit points, mends with hearts and keeps an eye on the lives left' },
      { game: 'slippery-and-bouncy', as: 'slides on ice, rides a belt and is blown up by the wind' },
      { game: 'say-something', as: 'reads the signs and talks to Pip, Moss and Dot' },
      { game: 'pictures-and-cartoons', as: 'watches a picture, then a cartoon of a seed growing into a daisy' },
      { game: 'beat-the-clock', as: 'races a bar of light to a gate before it shuts' },
      { game: 'countdown', as: 'waits for a number to reach zero, and then drops through the floor' },
      { game: 'warning-first', as: 'waits out a rumble and a flicker before crossing' },
      { game: 'flash-safe', as: 'takes a hit with a beep, a face and a number instead of a flash' },
      { game: 'block-brains', as: 'waits at each gate for its lamp, then walks through' },
      { game: 'gusts', as: 'waits for a gust to lift the hero, and shelters from the next one' },
      { game: 'switches', as: 'pulls a lever to build a bridge' },
      { game: 'gravity-on-gravity-off', as: 'jumps a wall, then walks around it with gravity off' },
      { game: 'sounds-and-music', as: 'listens to a song in every room and a beep for every pickup' },
      { game: 'sound-board', as: 'steps on pad after pad to hear what each number sounds like' },
      { game: 'who-wins', as: 'throws a star at gumdrops big and small and learns whose power wins' },
      { game: 'scroll', as: 'stays in one room that is a whole screen, then walks a long level as the picture follows' },
      { game: 'day-night', as: 'goes in a door, and comes out in the same room at night' },
      { game: 'same-house', as: 'goes in three doors on one street and finds the same house with a new carpet, wallpaper and roof each time' },
      { game: 'colors', as: 'crosses a row of red and green plates that look alike to some players, then spikes and striped plates that never do' },
      { game: 'choose-hero', as: 'picks a door, and is Fast Feet or Big Hops for the same climb' },
      {
        game: 'home-keys',
        as: 'walks, jumps and throws with only the arrows, Space and Enter, crosses a gap that looks as if it needs a diagonal, and leaps for extra coins with Q and E',
      },
      { game: 'duck', as: 'ducks under a bluebird that flies at head height, then hops a rolling ball that a duck would not dodge' },
      { game: 'kit-moves', as: 'hops once however long Space is held, lifts up a cliff while Up is held and dashes across gaps one press at a time' },
      { game: 'many-weapons', as: 'fills a pouch with stars, another with flames, and finds that one key throws whichever is in the pouch' },
      { game: 'inventory', as: 'packs three crates and puts them down as a stair, then puts a flame down to throw a star' },
      { game: 'swim', as: 'falls in a creek that pulls left, floats in a deep pool and rides a lift up to a ledge' },
      { game: 'teach-test-twist', as: 'jumps a gap, drops into it past spikes, then goes in on purpose for a key' },
      { game: 'your-first-game', as: 'puts it all together: a jump, coins, a gumdrop, spikes, a key and a door' },
      { game: 'breakable-walls', as: 'bumps crates to rubble and catches spinning gems' },
      { game: 'walk-the-ground', as: 'tunnels through a hill, sinks through a soil trapdoor and climbs a ladder out from under the spikes' },
      { game: 'boss-hits', as: 'throws five stars at a cheerful bug that blocks a narrow way' },
      { game: 'searchlight', as: 'drops into a trench and waits while a friendly lamp on a rail walks over the hero' },
      { game: 'scripted', as: 'stands in front of a little stage and watches two friends act out a play' },
      { game: 'boss-phases', as: 'throws stars at a cheerful bug that turns quicker halfway and shrinks for its last hit' },
      { game: 'giant', as: 'pops a stone giant one part at a time, steps up to reach its head, and waits for a tin robot to stop blinking red' },
      { game: 'short-lived', as: 'waits for a bubble to pop and a sleepy gumdrop to wake up' },
      { game: 'follower', as: 'walks and jumps with Puff, a winged pup that flies after the hero and waits under a ledge' },
      { game: 'drop-down', as: 'hits a crate and watches Plop, a round green friend, drop out of the way' },
      { game: 'flock', as: 'walks and jumps under five birds that fly in a V and keep their shape' },
      { game: 'three-tokens', as: 'collects purple tokens until a gate will take its price, and then walks out through the gate' },
      { game: 'one-more-try', as: 'falls into a pit too deep to climb out of, and touches a post to start the level over' },
      { game: 'secret-doors', as: 'walks into a wall that is only a picture, and cracks a loose one with a bump' },
      { game: 'around-the-room', as: 'walks up the left wall, along the ceiling upside down and down the right wall, jumping blocks and trenches on each' },
      { game: 'word-lock', as: 'picks up speech bubbles, pays three to a lock, and gets them back from a tray' },
      { game: 'and-gate', as: 'bumps two dials on so a spark can light a lamp, then carries the light to a gate' },
      { game: 'voice', as: 'says hello at a press of Enter, and walks into two loudspeakers that talk' },
      { game: 'show-the-count', as: 'walks through dark bulbs that light up one by one, and takes the lit count to a gate' },
      { game: 'dice', as: 'walks into a rolling die to stop it, then takes the door its face picks' },
      { game: 'power-ladder', as: 'bumps a silver door with only a bronze key, fetches the silver key, and has a key left over for the next door' },
      { game: 'special-counters', as: 'carries a spare key from one level to the next, then finds a green door the gold key will not open' },
      { game: 'many-rooms', as: 'steps through doors into rooms that are all corners of one big map' },
      { game: 'overhead', as: 'walks round a table seen from above, then along four roads that run off the edge of one place and into the next' },
      { game: 'road-tiles', as: 'follows a road of straight pieces, round corners, diagonals and a bridge, one block at a time' },
      { game: 'town-links', as: 'steps onto a town that is one block on a world map, goes into a house and comes out of its door' },
      { game: 'blocks-budget', as: 'walks straight through a stone tower that is only a picture made of blocks' },
      { game: 'near-far', as: 'steps through a gap in a hedge into a small, pale far plane, then walks past a cliff in it' },
      { game: 'very-far', as: 'walks a road up close, then the same road as a tiny figure on a pale far ridge, with small slow steps' },
      { game: 'things-that-grow', as: 'watches a nest hatch birds, then steps on another nest to make it stop' },
      { game: 'take-the-wheel', as: 'jumps a bird on foot, then steps into a little kart that cannot jump and honks the next bird away' },
      { game: 'popups', as: 'touches coins that pay 100, 200 and 500 and watches each number rise and blink away' },
      { game: 'cutscenes', as: 'sits through a picture and some words, waits for a stage floor to drop away, and climbs to a door that picks their next tale' },
      { game: 'title-demo', as: 'looks at the pictures a title is made of, then reads how a demo that plays itself is recorded, key by key' },
      { game: 'dialog', as: 'talks with Pip, and then joins a group of friends who all talk at once' },
      {
        game: 'parallax',
        as: 'walks a path while the hills, a town and a fence go by at three speeds, then waits under drifting clouds for three suns to fill and open a door',
      },
      { game: 'horizon', as: 'walks a road to the horizon while beach balls roll out and grow, then waits for a finish arch to open the door' },
      {
        game: 'beltway',
        as: 'rides the bed of a truck while the scenery slides past, then watches a little car drive a loop and waits for three laps to open the door',
      },
      { game: 'momentum', as: 'glides on after letting go, and runs up to hop wide gaps' },
      { game: 'jump-boots', as: 'taps up a tall cliff like a jet pack, then jumps twice in boots that start with two jumps' },
      { game: 'diagonal-wrap', as: 'follows a road down the map and out of the bottom, then round the map three times on a tilted one' },
      { game: 'shore', as: 'crosses a pier over a sea that turns itself, then walks a beach where the waves run up the sand and back' },
      { game: 'twinkle', as: 'walks a night meadow under stars that blink all at once, then under stars that twinkle in no step' },
      { game: 'snow', as: 'leaves bootprints on two snowy walks under swaying flakes, beside a growing drift' },
      { game: 'lightning-bugs', as: 'walks a meadow at dusk past six fireflies that blink as one, then a meadow of fireflies that each keep their own time' },
      {
        game: 'flicker',
        as: 'walks a castle hall of pulsing and flickering torches and waving flags, a cliff beside a waterfall, and a hill with a fire and its sparks',
      },
      {
        game: 'fireworks',
        as: 'watches launchers send up rockets that burst at the top, launches one of their own with Enter, then watches a big show over a sleeping town',
      },
      {
        game: 'lightning',
        as: 'walks a field in a storm where the sky flashes and a bolt strikes a far hill, then hops stepping stones that light up with the sky',
      },
    ],
  },
];

/** A hidden thing's place, from its game's about.json (hidden.json): only the level, never where on it. */
/** The eight helpers who lead the Starters Kit does not (games/kit/starter/heroLook.ts has their looks): the same blocks in other colors. */
const HELPERS: { id: string; name: string; role: string; hi: string; look: string; game: CastGame }[] = [
  {
    id: 'mia',
    name: 'Mia',
    role: 'A Starter explorer, in a purple beanie',
    hi: 'Hi! Look both ways, then jump.',
    look: 'fair skin, auburn hair, a purple beanie and a gold hoodie',
    game: 'keys-and-doors',
  },
  {
    id: 'lena',
    name: 'Lena',
    role: 'A Starter explorer, in a red beanie',
    hi: 'Ready when you are. Arrows to walk, Space to jump.',
    look: 'deep brown skin, black hair, a red beanie and a teal hoodie',
    game: 'meet-the-monsters',
  },
  {
    id: 'mara',
    name: 'Mara',
    role: 'A Starter explorer, in a green beanie',
    hi: 'Doors are my favorite. What is behind this one?',
    look: 'tan skin, brown hair, a green beanie and a pink hoodie',
    game: 'room-to-room',
  },
  {
    id: 'lian',
    name: 'Lian',
    role: 'A Starter explorer, in a blue beanie',
    hi: 'Coins first, then the rest.',
    look: 'fair skin, silver hair, a blue beanie and a red hoodie',
    game: 'coins-and-score',
  },
  {
    id: 'yana',
    name: 'Yana',
    role: 'A Starter explorer, in a pink beanie',
    hi: 'Bump it, break it, and see what falls out!',
    look: 'brown skin, blond hair, a pink beanie and a blue hoodie',
    game: 'breakable-walls',
  },
  {
    id: 'nova',
    name: 'Nova',
    role: 'A green alien explorer, in a gold beanie',
    hi: 'Greetings from far away. Where do we dig?',
    look: 'green skin, teal hair, a gold beanie and a purple hoodie',
    game: 'walk-the-ground',
  },
  {
    id: 'rima',
    name: 'Rima',
    role: 'A purple alien explorer, in a teal beanie',
    hi: 'Spikes? I will watch my step.',
    look: 'purple skin, plum hair, a teal beanie and a gold hoodie',
    game: 'watch-your-step',
  },
  {
    id: 'lami',
    name: 'Lami',
    role: 'A blue alien explorer, in a red beanie',
    hi: 'Things grow here. So do I!',
    look: 'blue skin, silver hair, a red beanie and a green hoodie',
    game: 'things-that-grow',
  },
];

/** The cast with Kit's list split by who leads each Starter (starterHeroes.ts), and the helpers after him. */
export function withHelpers(list: CastMember[]): CastMember[] {
  const kit = list.find((m) => m.id === 'kit')!;
  const descriptions = new Map(kit.appears.map((a) => [a.game, a]));
  const mine = (name: string) =>
    Object.entries(STARTER_HEROES)
      .filter(([, hero]) => hero === name)
      .map(([id]) => {
        const game = id as CastGame;
        return descriptions.get(game) ?? { game, as: 'leads this Starter' };
      });
  const helpers: CastMember[] = HELPERS.map((h) => ({
    id: h.id,
    name: h.name,
    role: h.role,
    hi: h.hi,
    art: {
      game: h.game,
      width: 20,
      height: 40,
      alt: `${h.name}, a small cheerful kid with ${h.look}, gray pants and white sneakers`,
    },
    bio: `A small, cheerful explorer with ${h.look}, drawn from the very same blocks as Kit, so every key, jump and climb works the same. ${h.name} leads the Starters shown below, and walks, jumps and climbs through them as Kit would.`,
    appears: mine(h.name.toUpperCase()),
  }));
  const at = list.indexOf(kit) + 1;
  return [...list.slice(0, at - 1), { ...kit, appears: mine('KIT') }, ...helpers, ...list.slice(at)];
}

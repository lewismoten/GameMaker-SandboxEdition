// Ink colors and red-channel measurements shared by hidden artwork and the on-screen film.
// Extracted by OpenAI Codex.
/** The answer's ink on screen: a very pale cyan, hardly different from the white decoys. */
export const CYAN_INK = 'rgb(204,250,255)';
/** The answer's ink on paper: a stronger cyan, so real red cellophane over a print shows it dark enough. */
export const PRINT_CYAN_INK = 'rgb(160,240,255)';
/** The red lines over everything, saturated to light; every one has full red. */
export const LINE_INKS = ['rgb(255,0,0)', 'rgb(255,50,50)', 'rgb(255,90,110)', 'rgb(255,30,80)'];
/** The decoy strokes: pale pinks and lilacs about as light as the cyan; full red. */
export const DECOY_INKS = ['rgb(255,255,255)', 'rgb(255,252,246)', 'rgb(255,248,255)'];
/** The paper under it all, a pale pink. */
export const FIELD_INK = 'rgb(255,196,202)';

const rgb = (color: string) => (color.match(/\d+/g) ?? []).map(Number);

/** Rec. 601 luma of an "rgb(r,g,b)" color, 0-255. */
export function luma(color: string): number {
  const [r, g, b] = rgb(color);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** How light a color looks through pure red film, 0-255: only its red gets through. */
export function throughRedFilm(color: string): number {
  return rgb(color)[0];
}

/** How much the red film view stretches the red channel (1 = plain red film). */
export const RED_VIEW_GAIN = 4;

/** Red through the on-screen film for a color, 0-255 (see redFilmView.ts ensureRedView). */
export function throughRedView(color: string): number {
  return Math.max(0, Math.min(255, Math.round(RED_VIEW_GAIN * throughRedFilm(color) + (1 - RED_VIEW_GAIN) * 255)));
}

// Interpolate a column along a path whose points run from higher rows to lower rows.

/** Return the column at a row, or the final column when no segment contains the row. */
export function pathAt(path: [number, number][], y: number): number {
  for (let i = 0; i + 1 < path.length; i++) {
    const [y0, x0] = path[i];
    const [y1, x1] = path[i + 1];
    if (y <= y0 && y >= y1) return y0 === y1 ? x1 : x0 + ((x1 - x0) * (y0 - y)) / (y0 - y1);
  }
  return path[path.length - 1][1];
}

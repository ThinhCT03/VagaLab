export type QrCell = { x: number; y: number };

type DecorativeQrOptions = {
  /** Modules per side. */
  modules: number;
  /** Seed for the deterministic pseudo-random data area. */
  seed: number;
  /** Half-open square [start, end) left empty for a centre plate, in modules. */
  plate?: { start: number; end: number };
};

/**
 * Deterministic decorative QR-like pattern: real finder and timing patterns, pseudo-random data.
 * There is no format information, error correction or payload, so the illustration can never be
 * scanned to a live URL or a payable account. Finder squares are drawn by the caller.
 */
export function decorativeQrCells({ modules: n, seed: initialSeed, plate }: DecorativeQrOptions): QrCell[] {
  const cells: QrCell[] = [];
  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);
  const inPlate = (x: number, y: number) =>
    plate !== undefined && x >= plate.start && x < plate.end && y >= plate.start && y < plate.end;
  let seed = initialSeed;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      if (inFinder(x, y) || inPlate(x, y)) continue;
      const timing = (x === 6 || y === 6) && (x + y) % 2 === 0;
      if (timing || (seed >> 16) % 100 < 47) cells.push({ x, y });
    }
  }
  return cells;
}

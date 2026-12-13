import { describe, expect, it } from "vitest";
import {
  ANCHORS,
  ANTENNA,
  BOARD,
  HOLE,
  PRESENTATION,
  antennaPath,
  antennaVertices,
  apply,
  project,
  screenOffsetInBoard,
} from "../../src/components/landing/pcb-keychain/geometry";

describe("antenna artwork", () => {
  const vertices = antennaVertices();

  it("produces the configured number of turns as an axis-aligned polyline", () => {
    expect(vertices).toHaveLength(1 + ANTENNA.turns * 4);
    for (let i = 1; i < vertices.length; i++) {
      const a = vertices[i - 1]!;
      const b = vertices[i]!;
      expect(a.x === b.x || a.y === b.y, `segment ${i} is axis-aligned`).toBe(true);
    }
  });

  it("stays inside the board with edge clearance and clear of the keyring hole", () => {
    const margin = ANTENNA.width / 2 + 10;
    for (const v of vertices) {
      expect(v.x).toBeGreaterThanOrEqual(margin);
      expect(v.x).toBeLessThanOrEqual(BOARD.w - margin);
      expect(v.y).toBeLessThanOrEqual(BOARD.h - margin);
      expect(v.y).toBeGreaterThan(HOLE.cy + HOLE.ring + ANTENNA.width);
    }
  });

  it("keeps a gap between neighbouring turns so traces never touch", () => {
    expect(ANTENNA.pitch - ANTENNA.width).toBeGreaterThanOrEqual(6);
    // Each turn's top edge sits exactly one pitch inside the previous one.
    const tops = vertices.filter((_, i) => i % 4 === 1).map((v) => v.y);
    tops.slice(1).forEach((y, i) => expect(y - tops[i]!).toBe(ANTENNA.pitch));
  });

  it("renders as a valid path string", () => {
    expect(antennaPath()).toMatch(/^M[\d.]+ [\d.]+( [LQ][\d. ]+)+$/);
  });
});

describe("presentation projection", () => {
  it("keeps every board corner and overlay anchor inside the art box", () => {
    const points = [
      { x: 0, y: 0 },
      { x: BOARD.w, y: 0 },
      { x: BOARD.w, y: BOARD.h },
      { x: 0, y: BOARD.h },
      ...Object.values(ANCHORS),
    ];
    for (const p of points) {
      const { left, top } = project(p);
      expect(left).toBeGreaterThan(0);
      expect(left).toBeLessThan(100);
      expect(top).toBeGreaterThan(0);
      expect(top).toBeLessThan(100);
    }
  });

  it("converts a screen offset into board units and back", () => {
    const offset = screenOffsetInBoard(0, 14);
    const origin = apply(PRESENTATION, { x: 0, y: 0 });
    const moved = apply(PRESENTATION, offset);
    expect(moved.x - origin.x).toBeCloseTo(0, 6);
    expect(moved.y - origin.y).toBeCloseTo(14, 6);
  });
});

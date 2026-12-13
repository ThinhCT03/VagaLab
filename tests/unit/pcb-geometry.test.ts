import { describe, expect, it } from "vitest";
import {
  ANCHORS,
  BOARD,
  KEY_HOLE,
  MOUNT_DRILL,
  MOUNT_HOLES,
  MOUNT_KEEPOUT,
  NFC_ZONE,
  PARTS,
  ROUTES,
  boardWithHolesPath,
  hatchBars,
  nfcPanel,
  nfcRings,
  project,
} from "../../src/components/landing/pcb-card/geometry";

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("Signature card mechanics (Rev 1.0 targets)", () => {
  it("is an ID-1 card: 85.6 × 54 mm with R3 corners", () => {
    expect(BOARD).toMatchObject({ w: 856, h: 540, radius: 30 });
  });

  it("has four Ø2.2 mm mounting holes and one Ø5–6 mm keyring hole", () => {
    expect(MOUNT_HOLES).toHaveLength(4);
    expect(MOUNT_DRILL * 2).toBe(22);
    expect(KEY_HOLE.drill * 2).toBeGreaterThanOrEqual(50);
    expect(KEY_HOLE.drill * 2).toBeLessThanOrEqual(60);
  });

  it("keeps every hole keep-out inside the board and clear of the others", () => {
    const holes = [
      ...MOUNT_HOLES.map((p) => ({ ...p, r: MOUNT_KEEPOUT })),
      { x: KEY_HOLE.cx, y: KEY_HOLE.cy, r: KEY_HOLE.keepout },
    ];
    for (const h of holes) {
      expect(h.x - h.r).toBeGreaterThan(0);
      expect(h.y - h.r).toBeGreaterThan(0);
      expect(h.x + h.r).toBeLessThan(BOARD.w);
      expect(h.y + h.r).toBeLessThan(BOARD.h);
    }
    for (let i = 0; i < holes.length; i++) {
      for (let j = i + 1; j < holes.length; j++) {
        expect(dist(holes[i]!, holes[j]!)).toBeGreaterThan(holes[i]!.r + holes[j]!.r);
      }
    }
  });

  it("cuts the keyring hole on opposite sides for front and back", () => {
    expect(boardWithHolesPath(false)).toContain(`M${KEY_HOLE.cx + KEY_HOLE.drill} ${KEY_HOLE.cy}`);
    expect(boardWithHolesPath(true)).toContain(`M${BOARD.w - KEY_HOLE.cx + KEY_HOLE.drill} ${KEY_HOLE.cy}`);
  });
});

describe("NFC touch zone", () => {
  const rings = nfcRings();

  it("draws the configured number of concentric rings, each one pitch inside the last", () => {
    expect(rings).toHaveLength(NFC_ZONE.rings);
    rings.slice(1).forEach((r, i) => {
      expect(r.x - rings[i]!.x).toBe(NFC_ZONE.pitch);
      expect(rings[i]!.size - r.size).toBe(NFC_ZONE.pitch * 2);
    });
    expect(NFC_ZONE.pitch - NFC_ZONE.width).toBeGreaterThanOrEqual(8);
  });

  it("stays on the board and clear of the mounting holes", () => {
    const outer = rings[0]!;
    const half = NFC_ZONE.width / 2;
    expect(outer.x - half).toBeGreaterThan(0);
    expect(outer.x + outer.size + half).toBeLessThan(BOARD.w);
    for (const h of MOUNT_HOLES) {
      const clearX = h.x + MOUNT_KEEPOUT < outer.x || h.x - MOUNT_KEEPOUT > outer.x + outer.size;
      const clearY = h.y + MOUNT_KEEPOUT < outer.y - half || h.y - MOUNT_KEEPOUT > outer.y + outer.size + half;
      expect(clearX || clearY).toBe(true);
    }
  });

  it("puts the prompt panel inside the innermost ring", () => {
    const inner = rings[rings.length - 1]!;
    const panel = nfcPanel();
    expect(panel.x).toBeGreaterThan(inner.x);
    expect(panel.x + panel.size).toBeLessThan(inner.x + inner.size);
  });
});

describe("artwork routing", () => {
  it("uses only horizontal, vertical and 45° segments", () => {
    for (const route of ROUTES) {
      const tokens = route.d.match(/[MLHV][^MLHV]*/g) ?? [];
      let cur = { x: 0, y: 0 };
      for (const t of tokens) {
        const nums = t.slice(1).trim().split(/[\s,]+/).map(Number);
        const next =
          t[0] === "H" ? { x: nums[0]!, y: cur.y } : t[0] === "V" ? { x: cur.x, y: nums[0]! } : { x: nums[0]!, y: nums[1]! };
        if (t[0] === "L") {
          expect(Math.abs(next.x - cur.x), `${route.d}: ${t}`).toBe(Math.abs(next.y - cur.y));
        }
        cur = next;
      }
    }
  });

  it("produces closed hatch bars", () => {
    const bars = hatchBars();
    expect(bars.length).toBeGreaterThanOrEqual(5);
    for (const bar of bars) expect(bar).toMatch(/Z$/);
  });
});

describe("presentation projection", () => {
  it("keeps every board corner, part and overlay anchor inside the art box", () => {
    const points = [
      { x: 0, y: 0 },
      { x: BOARD.w, y: 0 },
      { x: BOARD.w, y: BOARD.h },
      { x: 0, y: BOARD.h },
      ...Object.values(PARTS),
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

  it("places the LED to the upper right of the NFC zone centre, as on the card", () => {
    const led = project(PARTS.led);
    const nfc = project(ANCHORS.nfc);
    expect(led.left).toBeGreaterThan(nfc.left);
    expect(led.top).toBeLessThan(nfc.top);
  });
});

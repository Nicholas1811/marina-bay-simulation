// The district plan. 1 unit is about 10 metres; east is +x, north is -z.
import { CatmullRomCurve3, Vector3 } from 'three';
import { createRandom } from './random.js';

export const GROUND_Y = 0.8;
export const ROAD_WIDTH = 2.8;
export const MAP_SIZE = 320;

// Rounds a closed polygon by repeatedly cutting its corners.
function roundCorners(points, passes) {
  let result = points;
  for (let pass = 0; pass < passes; pass++) {
    result = result.flatMap(([x, z], i) => {
      const [nx, nz] = result[(i + 1) % result.length];
      return [
        [x * 0.75 + nx * 0.25, z * 0.75 + nz * 0.25],
        [x * 0.25 + nx * 0.75, z * 0.25 + nz * 0.75],
      ];
    });
  }
  return result;
}

export const SHORELINE = roundCorners([
  [-420, -420], [240, -420], [160, -120], [104, -70], [94, -36], [60, -34], [20, -34], [-10, -35],
  [-20, -33], [-26, -23], [-27, 0], [-25, 20], [-16, 30], [0, 32], [14, 30], [21, 21],
  [22, 0], [22, -21], [27, -25], [60, -24], [95, -22], [103, 0], [101, 45], [80, 72],
  [30, 88], [-40, 93], [-90, 120], [-420, 190],
], 3);

const line = (...points) => new CatmullRomCurve3(points.map(([x, z]) => new Vector3(x, 0, z)));

export const ROAD_LINES = [
  line([39, -50], [38.4, -30], [39.6, -5], [39.2, 20], [38, 36.6]),
  line([-33, -52], [-10, -51.4], [15, -52.4], [39, -50.4], [48, -50]),
  line([-33, -52], [-34, -38], [-33.4, -24], [-33, -12]),
  line([-33, -12], [-34.4, 8], [-32.6, 26], [-27, 37]),
  line([-27, 37], [-6, 39.8], [18, 39], [38, 36.6], [48, 36]),
  line([48, -50], [49.2, -28], [50, 0], [49, 22], [48, 36]),
];

const ROAD_SAMPLES = ROAD_LINES.flatMap((road) => road.getSpacedPoints(80));

export function isLand(x, z) {
  let inside = false;
  for (let i = 0, j = SHORELINE.length - 1; i < SHORELINE.length; j = i++) {
    const [xi, zi] = SHORELINE[i];
    const [xj, zj] = SHORELINE[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToRoads(x, z) {
  let nearest = Infinity;
  for (const p of ROAD_SAMPLES) nearest = Math.min(nearest, Math.hypot(p.x - x, p.z - z));
  return nearest;
}

export function distanceToShore(x, z) {
  let nearest = Infinity;
  for (let i = 0; i < SHORELINE.length; i++) {
    const [ax, az] = SHORELINE[i];
    const [bx, bz] = SHORELINE[(i + 1) % SHORELINE.length];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0), 1);
    nearest = Math.min(nearest, Math.hypot(ax + dx * t - x, az + dz * t - z));
  }
  return nearest;
}

export const isGarden = (x, z) => x > 52 && z > -24 && z < 66;

// Areas occupied by landmarks: [x, z, radius].
export const LANDMARK_AREAS = [
  [27, -17, 6], [30, -6, 7], [30, 6, 7], [30, 18, 7], [30, 25, 4],
  [66, -14, 8.5], [83, -12, 6.5], [66, 8, 7],
  [-14, -43, 6], [-3, -43, 6], [66, -46, 10], [-24.5, -13, 3], [-40.5, -11, 4.5],
];

const tower = (x, z, w, d, h, shape, style, extra = {}) => ({ x, z, w, d, h, shape, style, rot: 0, ...extra });

// Recognisable towers of the financial district, with approximate heights.
const NAMED_TOWERS = [
  tower(-44, -2, 5.2, 5.2, 28, 'octagon', 'stone', { setbacks: [0.62, 0.84] }), // UOB Plaza
  tower(-50.5, -7, 4.6, 4.6, 16.2, 'octagon', 'stone'),
  tower(-51, 5, 6, 6, 28, 'triangle', 'silver', { rot: 0.5 }), // One Raffles Place
  tower(-58, 2, 4.6, 4.2, 21, 'box', 'glass'),
  tower(-53, 14, 5.2, 5.2, 28, 'chamfer', 'dark', { setbacks: [0.55, 0.8] }), // Republic Plaza
  tower(-42.5, 17.5, 6, 4.6, 24.5, 'ellipse', 'glass', { rot: 0.3 }), // Ocean Financial Centre
  tower(-43, 8, 4.4, 4.4, 17.5, 'ellipse', 'silver'),
  tower(-47.5, 24, 4.8, 4.8, 28, 'chamfer', 'silver', { rot: 0.2 }), // CapitaSpring
  tower(-41, 31, 4.6, 5.4, 24.5, 'box', 'glass', { rot: -0.35 }), // One Raffles Quay
  tower(-42, 39, 4.4, 4.4, 15.5, 'chamfer', 'glass', { rot: -0.35 }),
  tower(-31.5, 45, 5.8, 3.4, 24.5, 'ellipse', 'glass', { rot: 0.7, lean: 0.55 }), // The Sail
  tower(-24.5, 45.5, 5.2, 3.2, 21.5, 'ellipse', 'glass', { rot: 0.5, lean: 0.5 }),
  tower(-16.5, 46, 5.4, 5, 18.6, 'chamfer', 'glass'), // Marina Bay Financial Centre
  tower(-9, 47, 5.4, 5, 24.5, 'chamfer', 'dark'),
  tower(-1, 46, 6, 5, 23.9, 'chamfer', 'glass'),
  tower(-11, 56, 5.4, 5, 22.9, 'box', 'silver'), // Asia Square
  tower(-3, 56, 5.4, 5, 22.1, 'box', 'silver'),
  tower(8.5, 49, 6, 5, 22.5, 'chamfer', 'dark', { rot: 0.15 }), // Marina One
  tower(17, 49, 6, 5, 22.5, 'chamfer', 'dark', { rot: -0.15 }),
  tower(-59, 22, 5, 5, 24.5, 'ellipse', 'glass'), // CapitaGreen
  tower(-63, 36, 5.4, 5.4, 29, 'chamfer', 'glass'), // Guoco Tower
  tower(-52, 33, 5, 4.4, 19.4, 'box', 'stone'),
  tower(-52, 44, 5, 5, 17, 'chamfer', 'glass'),
  tower(-65, 11, 5, 5, 20.5, 'box', 'stone'),
  tower(12, -62, 6, 5, 6.4, 'chamfer', 'stone'), // Marina Centre hotels
  tower(21, -62, 6, 5, 7, 'chamfer', 'stone'),
  tower(30, -62, 6, 5, 6.6, 'triangle', 'stone', { rot: 0.4 }),
  tower(-52, -58, 5, 5, 22.6, 'ellipse', 'silver'), // Swissotel The Stamford
  tower(-46, -66, 5, 4, 14, 'box', 'glass'),
  tower(-1, -64, 6, 6, 4.6, 'box', 'glass'),
];

function fillCity(named) {
  const random = createRandom(65);
  const placed = [...named];
  const styles = ['stone', 'stone', 'glass', 'silver', 'dark'];
  for (let attempt = 0; attempt < 5200; attempt++) {
    const x = -170 + random() * 260;
    const z = -190 + random() * 280;
    const w = 2.6 + random() * 3;
    const d = 2.6 + random() * 3;
    const radius = Math.hypot(w, d) / 2;
    const downtown = Math.hypot(x + 56, z - 15);
    if (isGarden(x, z) || !isLand(x, z) || distanceToShore(x, z) < 4.5) continue;
    if (x > 40 && z > -60) continue;
    if (distanceToRoads(x, z) < radius + 3) continue;
    if (random() < 0.35 && downtown > 60) continue;
    if (LANDMARK_AREAS.some(([ax, az, r]) => Math.hypot(ax - x, az - z) < r + radius)) continue;
    if (placed.some((b) => Math.hypot(b.x - x, b.z - z) < radius + Math.hypot(b.w, b.d) / 2 + 0.7)) continue;
    const inView = x > -40 && z < -55; // keep the opening view of the bay clear
    const height = inView ? 1.2 + random() * 1.8 :
      downtown < 45 ? 5 + random() * random() * 17 : z > 40 ? 4 + random() * 7 : 1.6 + random() * random() * 7;
    placed.push(tower(x, z, w, d, height, random() < 0.75 ? 'box' : 'chamfer', styles[Math.floor(random() * 5)], {
      rot: x < -36 ? 0.18 : 0,
    }));
  }
  return placed;
}

export const BUILDINGS = fillCity(NAMED_TOWERS);

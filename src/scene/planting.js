// Decides where trees stand and what they look like.
import { BufferAttribute, Color, CylinderGeometry, IcosahedronGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BUILDINGS, GROUND_Y, LANDMARK_AREAS, ROAD_LINES, distanceToRoads, distanceToShore, isGarden, isLand,
} from './layout.js';
import { createRandom } from './random.js';

export const EXTRA_TREES = 2000;
const GARDEN_TREES = 620;
const ROAD_CLEARANCE = 2.1;

const isBuilt = (x, z) =>
  BUILDINGS.some((b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(b.w, b.d) / 2 + 0.3) ||
  LANDMARK_AREAS.some(([ax, az, r]) => Math.hypot(ax - x, az - z) < r + 0.2);

const isPlantable = (x, z) =>
  isLand(x, z) && distanceToShore(x, z) > 0.9 && distanceToRoads(x, z) > ROAD_CLEARANCE && !isBuilt(x, z);

function makeTree(x, z, random) {
  return { x, y: GROUND_Y, z, size: 0.75 + random() * 0.6, turn: random() * 6.28, tone: random() };
}

function scatter(count, random, pick) {
  const trees = [];
  while (trees.length < count) {
    const [x, z] = pick();
    if (isPlantable(x, z)) trees.push(makeTree(x, z, random));
  }
  return trees;
}

function streetTrees(random) {
  return ROAD_LINES.flatMap((road) => {
    const count = Math.floor(road.getLength() / 2.6);
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count;
      const p = road.getPointAt(t);
      const direction = road.getTangentAt(t);
      return [-2.45, 2.45].map((side) => [p.x - direction.z * side, p.z + direction.x * side]);
    }).flat();
  })
    .filter(([x, z]) => isPlantable(x, z))
    .map(([x, z]) => makeTree(x, z, random));
}

// Existing trees are always there. Extra trees appear in order as they are added.
export function planTrees() {
  const random = createRandom(77);
  const gardens = scatter(GARDEN_TREES, random, () => {
    let spot;
    do spot = [52 + random() * 50, -24 + random() * 90]; while (!isGarden(...spot));
    return spot;
  });
  const extra = scatter(EXTRA_TREES, random, () => {
    const angle = random() * Math.PI * 2;
    const reach = 28 + random() * 72;
    return [2 + Math.cos(angle) * reach, -6 + Math.sin(angle) * reach];
  });
  return { existing: [...streetTrees(random), ...gardens], extra };
}

export function planParkTrees(roadIndex) {
  const random = createRandom(200 + roadIndex);
  const road = ROAD_LINES[roadIndex];
  const count = Math.floor(road.getLength() * 1.5);
  return Array.from({ length: count }, (_, i) => {
    const t = (i + random() * 0.8) / count;
    const p = road.getPointAt(Math.min(t, 1));
    const direction = road.getTangentAt(Math.min(t, 1));
    const side = (i % 2 ? 1 : -1) * (0.75 + random() * 1.05);
    return { ...makeTree(p.x - direction.z * side, p.z + direction.x * side, random), size: 0.6 + random() * 0.4 };
  });
}

// A broad rain-tree shape, darker underneath so the crown looks full.
export function treeGeometry() {
  const crown = [
    [0, 1.35, 0, 0.62, 1], [0.42, 1.18, 0.14, 0.42, 1], [-0.36, 1.2, 0.26, 0.42, 1], [-0.05, 1.16, -0.42, 0.4, 1],
  ].map(([x, y, z, r, detail], n) => {
    const random = createRandom(n + 3);
    const blob = new IcosahedronGeometry(r, detail);
    const bumps = new Map();
    const positions = blob.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      const key = [positions.getX(i), positions.getY(i), positions.getZ(i)].map((v) => v.toFixed(3)).join();
      if (!bumps.has(key)) bumps.set(key, 0.84 + random() * 0.32);
      const bump = bumps.get(key);
      positions.setXYZ(i, positions.getX(i) * bump, positions.getY(i) * bump * 0.72, positions.getZ(i) * bump);
    }
    return blob.translate(x, y, z);
  });
  const trunk = new CylinderGeometry(0.05, 0.09, 1.1, 5).translate(0, 0.55, 0).toNonIndexed();
  const paint = (geometry, colorAt) => {
    const positions = geometry.getAttribute('position');
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) colorAt(positions.getY(i)).toArray(colors, i * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
  };
  const shade = new Color(0x5c6b48);
  const light = new Color(0xffffff);
  const height = (y) => Math.min(Math.max((y - 0.85) / 0.85, 0), 1);
  return mergeGeometries([
    ...crown.map((blob) => paint(blob, (y) => shade.clone().lerp(light, height(y)))),
    paint(trunk, () => new Color(0x8a6a4c)),
  ]);
}

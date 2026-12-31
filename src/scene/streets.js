// Roads that can become parks, the cars on them, and every tree.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, Raycaster, RepeatWrapping, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ASSUMPTIONS, roadTraffic } from '../model.js';
import { GROUND_Y, ROAD_LINES, ROAD_WIDTH } from './layout.js';
import { planParkTrees, planTrees, treeGeometry } from './planting.js';
import { createRandom } from './random.js';

export const ROAD_NAMES = [
  'Bayfront Avenue', 'Raffles Avenue', 'Esplanade Drive', 'Fullerton Road', 'Marina Boulevard', 'Sheares Avenue',
];

const TOTAL_CARS = 210;
const PARK_WIDTH = 4.8;
const DECK_BOTTOM = 0.25;
const ROAD_TOP = GROUND_Y + 0.07;
const LANES = [-0.98, -0.38, 0.38, 0.98];
const PETROL_COLORS = [0xf2f1ec, 0xd9d9d6, 0x8d9296, 0x3a3f45, 0xa93a32, 0x5b6470, 0xc9b58f].map((c) => new Color(c));
const EV_COLOR = new Color(0x17c3a2);
const TREE_TONES = [new Color(0x3f6a35), new Color(0x74934a)];
const CLICK_TOLERANCE_PX = 5;

export const isClick = (dx, dy) => Math.hypot(dx, dy) <= CLICK_TOLERANCE_PX;

// A press counts as a click only if the pointer never strayed, so orbiting out
// and back does not change a road.
export function createClickTracker() {
  let start = null;
  const move = (x, y) => {
    if (start && !isClick(x - start.x, y - start.y)) start = null;
  };
  return {
    press(x, y) { start = { x, y }; },
    move,
    cancel() { start = null; },
    release(x, y) {
      move(x, y);
      const clicked = start !== null;
      start = null;
      return clicked;
    },
  };
}

export const carCounts = (parks, total) => roadTraffic(parks).map((share) => Math.round(share * total));

// A slab that follows a road. Texture v runs across it and u runs along it.
function ribbon(road, width, bottom, top, offsetAt = () => 0) {
  const steps = Math.ceil(road.getLength() / 0.8);
  const positions = [];
  const uvs = [];
  const point = (i, side, y) => {
    const t = i / steps;
    const p = road.getPointAt(t);
    const d = road.getTangentAt(t);
    const across = offsetAt(t) + (side * width) / 2;
    return [p.x - d.z * across, y, p.z + d.x * across];
  };
  const quad = (a, b, c, d, uv) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(...uv[0], ...uv[1], ...uv[2], ...uv[0], ...uv[2], ...uv[3]);
  };
  const length = road.getLength();
  for (let i = 0; i < steps; i++) {
    const u0 = (i / steps) * length;
    const u1 = ((i + 1) / steps) * length;
    quad(point(i, -1, top), point(i, 1, top), point(i + 1, 1, top), point(i + 1, -1, top), [[u0, 0], [u0, 1], [u1, 1], [u1, 0]]);
    for (const side of [-1, 1]) {
      const face = [point(i, side, bottom), point(i, side, top), point(i + 1, side, top), point(i + 1, side, bottom)];
      if (side === 1) face.reverse();
      quad(...face, [[u0, 0.02], [u0, 0.02], [u1, 0.02], [u1, 0.02]]);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.computeVertexNormals();
  return geometry;
}

function drawnTexture(width, height, tileLength, draw) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  draw(element.getContext('2d'));
  const texture = new CanvasTexture(element);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(1 / tileLength, 1);
  texture.anisotropy = 16;
  return texture;
}

const asphaltTexture = () =>
  drawnTexture(256, 256, 2.4, (g) => {
    g.fillStyle = '#4b4f53';
    g.fillRect(0, 0, 256, 256);
    const random = createRandom(2);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = random() < 0.5 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.05)';
      g.fillRect(random() * 256, random() * 256, 3, 3);
    }
    g.fillStyle = '#cfcbc0';
    g.fillRect(0, 0, 256, 9);
    g.fillRect(0, 247, 256, 9);
    g.fillStyle = '#efece2';
    g.fillRect(0, 122, 256, 4);
    g.fillRect(0, 130, 256, 4);
    for (const y of [66, 188]) g.fillRect(0, y, 120, 5);
  });

const lawnTexture = () =>
  drawnTexture(512, 256, 9, (g) => {
    g.fillStyle = '#7ea04c';
    g.fillRect(0, 0, 512, 256);
    const random = createRandom(6);
    for (let i = 0; i < 5000; i++) {
      g.fillStyle = `rgba(${70 + random() * 90},${110 + random() * 70},${40 + random() * 40},.35)`;
      g.fillRect(random() * 512, random() * 256, 4, 4);
    }
    for (let i = 0; i < 130; i++) {
      g.fillStyle = ['#e58aa6', '#f4d463', '#f5efe4', '#c86bb0'][i % 4];
      g.beginPath();
      g.arc(random() * 512, random() < 0.5 ? 14 + random() * 26 : 216 + random() * 26, 3, 0, 7);
      g.fill();
    }
  });

function carGeometry() {
  const paint = (geometry, color) => {
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) new Color(color).toArray(colors, i);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    return geometry;
  };
  return mergeGeometries([
    paint(new BoxGeometry(0.4, 0.15, 0.86).translate(0, 0.16, 0), 0xffffff),
    paint(new BoxGeometry(0.34, 0.13, 0.42).translate(0, 0.3, -0.04), 0x2b3a44),
    paint(new BoxGeometry(0.3, 0.02, 0.34).translate(0, 0.375, -0.04), 0xffffff),
    paint(new BoxGeometry(0.42, 0.09, 0.66).translate(0, 0.07, 0), 0x1c1e20),
  ]);
}

function createTrees(geometry, material, trees) {
  const mesh = new InstancedMesh(geometry, material, trees.length);
  const holder = new Object3D();
  const color = new Color();
  trees.forEach((tree, i) => {
    holder.position.set(tree.x, tree.y, tree.z);
    holder.rotation.y = tree.turn;
    holder.scale.setScalar(tree.size);
    holder.updateMatrix();
    mesh.setMatrixAt(i, holder.matrix);
    mesh.setColorAt(i, color.lerpColors(...TREE_TONES, tree.tone));
  });
  mesh.computeBoundingSphere();
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createTraffic(scene) {
  const random = createRandom(51);
  const tracks = ROAD_LINES.map((road) => {
    const steps = Math.ceil(road.getLength() * 3);
    return {
      length: road.getLength(),
      points: road.getSpacedPoints(steps),
      directions: Array.from({ length: steps + 1 }, (_, i) => road.getTangentAt(i / steps)),
    };
  });
  const fleet = ROAD_LINES.map(() =>
    Array.from({ length: TOTAL_CARS }, (_, i) => ({
      lane: LANES[i % 4],
      progress: random(),
      speed: 2.4 + random() * 0.9,
      evRank: random(),
      color: PETROL_COLORS[Math.floor(random() * PETROL_COLORS.length)],
    })));
  const mesh = new InstancedMesh(
    carGeometry(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 }),
    TOTAL_CARS * ROAD_LINES.length,
  );
  mesh.frustumCulled = false;
  scene.add(mesh);

  let active = [];
  const holder = new Object3D();
  const position = new Vector3();
  return {
    setTraffic(parks, evShare) {
      active = carCounts(parks, TOTAL_CARS).flatMap((count, r) =>
        fleet[r].slice(0, count).map((car) => ({ car, track: tracks[r] })));
      mesh.count = active.length;
      active.forEach(({ car }, i) => mesh.setColorAt(i, car.evRank < evShare ? EV_COLOR : car.color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    move(seconds) {
      active.forEach(({ car, track }, i) => {
        // Singapore drives on the left.
        const forward = car.lane < 0 ? 1 : -1;
        car.progress = (car.progress + (forward * car.speed * seconds) / track.length + 1) % 1;
        const at = car.progress * (track.points.length - 1);
        const index = Math.min(Math.floor(at), track.points.length - 2);
        const direction = track.directions[index];
        position.lerpVectors(track.points[index], track.points[index + 1], at - index);
        holder.position.set(position.x - direction.z * car.lane, ROAD_TOP, position.z + direction.x * car.lane);
        holder.rotation.y = Math.atan2(direction.x * forward, direction.z * forward);
        holder.updateMatrix();
        mesh.setMatrixAt(i, holder.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// Calls back with the road under the pointer, ignoring roads hidden by buildings.
function watchPointer(world, targets, occluders, { onHover, onClick }) {
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const { domElement, camera } = world;
  const roadAt = (event) => {
    const box = domElement.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects(targets, false);
    if (!hit) return null;
    const [blocker] = raycaster.intersectObjects(occluders, false);
    return blocker && blocker.distance < hit.distance ? null : targets.indexOf(hit.object);
  };

  const clicks = createClickTracker();
  let latestMove = null;
  domElement.addEventListener('pointerdown', (event) => {
    // A second finger means a pinch, not a click.
    if (event.isPrimary) clicks.press(event.clientX, event.clientY);
    else clicks.cancel();
  });
  domElement.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const road = clicks.release(event.clientX, event.clientY) ? roadAt(event) : null;
    if (road !== null) onClick(road);
  });
  domElement.addEventListener('pointercancel', clicks.cancel);
  domElement.addEventListener('pointermove', (event) => {
    if (event.isPrimary) clicks.move(event.clientX, event.clientY);
    if (event.pointerType === 'mouse' && event.buttons === 0) latestMove = event;
  });
  domElement.addEventListener('pointerleave', () => {
    latestMove = null;
    onHover(null);
  });
  // At most one hover check per frame.
  world.onFrame(() => {
    if (!latestMove) return;
    onHover(roadAt(latestMove));
    latestMove = null;
  });
}

export function addStreets(world, onToggleRoad, occluders = []) {
  const { scene } = world;
  const asphalt = new MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.9 });
  const lawn = new MeshStandardMaterial({ map: lawnTexture(), roughness: 1 });
  const path = new MeshStandardMaterial({ color: 0xdcc9a0, roughness: 0.95 });
  const leaves = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  const glow = new MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  const tree = treeGeometry();

  const roads = ROAD_LINES.map((line, i) => {
    const road = new Mesh(ribbon(line, ROAD_WIDTH, DECK_BOTTOM, ROAD_TOP), asphalt);
    const park = new Group();
    park.add(
      new Mesh(ribbon(line, PARK_WIDTH, DECK_BOTTOM, ROAD_TOP + 0.03), lawn),
      new Mesh(ribbon(line, 0.62, ROAD_TOP, ROAD_TOP + 0.06, (t) => Math.sin(t * line.getLength() * 0.42) * 0.55), path),
      createTrees(tree, leaves, planParkTrees(i)),
    );
    const highlight = new Mesh(ribbon(line, PARK_WIDTH, ROAD_TOP + 0.05, ROAD_TOP + 0.1), glow);
    highlight.visible = false;
    for (const surface of [road, park.children[0], park.children[1]]) surface.receiveShadow = true;
    scene.add(road, park, highlight);
    return { road, park, highlight };
  });

  const { existing, extra } = planTrees();
  scene.add(createTrees(tree, leaves, existing));
  const extraTrees = createTrees(tree, leaves, extra);
  scene.add(extraTrees);

  const traffic = createTraffic(scene);
  world.onFrame(traffic.move);

  function highlight(index) {
    roads.forEach((road, i) => { road.highlight.visible = i === index; });
    world.domElement.style.cursor = index === null ? '' : 'pointer';
  }
  watchPointer(world, roads.map((r) => r.highlight), occluders, { onHover: highlight, onClick: onToggleRoad });

  return {
    highlight,
    update({ trees, evShare, parks }) {
      extraTrees.count = Math.round((trees / ASSUMPTIONS.maxTrees) * extra.length);
      parks.forEach((isPark, i) => {
        roads[i].road.visible = !isPark;
        roads[i].park.visible = isPark;
      });
      traffic.setTraffic(parks, evShare);
      world.refreshShadows();
    },
  };
}

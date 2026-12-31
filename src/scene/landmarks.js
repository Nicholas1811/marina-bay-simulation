// The land, the city's buildings and the landmarks around the bay.
import {
  BoxGeometry, CatmullRomCurve3, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry,
  InstancedMesh, LatheGeometry, Mesh, MeshStandardMaterial, Object3D, Shape, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import { BUILDINGS, GROUND_Y, MAP_SIZE, SHORELINE } from './layout.js';
import { createRandom, shuffle } from './random.js';
import { createBatch, loft, outline, tube } from './shapes.js';
import { facadeTextures, groundTexture } from './textures.js';

const TAU = Math.PI * 2;
const at = (geometry, x, y, z) => geometry.translate(x, y, z);
const curve = (points, closed = false) => new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed);
const beam = (from, to, radius, sides = 5) => tube(curve([from, to]), radius, 1, sides);

function createMaterials() {
  const facade = (name) => {
    const { map, emissiveMap, surfaceMap } = facadeTextures(name);
    return new MeshStandardMaterial({
      map, emissiveMap, roughnessMap: surfaceMap, metalnessMap: surfaceMap,
      roughness: 1, metalness: 1, emissive: 0xffffff, emissiveIntensity: 0.4, vertexColors: true,
    });
  };
  const plain = (options) => new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...options });
  return {
    glass: facade('glass'),
    dark: facade('dark'),
    silver: facade('silver'),
    stone: facade('stone'),
    plain: plain({}),
    shell: plain({ side: DoubleSide, roughness: 0.45 }),
    metal: plain({ roughness: 0.35, metalness: 0.7 }),
    clear: plain({ roughness: 0.08, metalness: 0.35, transparent: true, opacity: 0.5, side: DoubleSide }),
  };
}

function addLand(scene) {
  const shape = new Shape(SHORELINE.map(([x, z]) => new Vector2(x, -z)));
  const geometry = new ExtrudeGeometry(shape, { depth: GROUND_Y + 1, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2).translate(0, -1, 0);
  const map = groundTexture();
  map.repeat.set(1 / MAP_SIZE, 1 / MAP_SIZE);
  map.offset.set(0.5, 0.5);
  const top = new MeshStandardMaterial({ map, roughness: 0.95 });
  const land = new Mesh(geometry, [top, new MeshStandardMaterial({ color: 0xb5a98f, roughness: 0.9 })]);
  land.receiveShadow = true;
  scene.add(land);
}

function placeRing(points, building, y, scale = 1, shiftX = 0) {
  const cos = Math.cos(building.rot);
  const sin = Math.sin(building.rot);
  return points.map(([px, pz]) => {
    const x = px * scale + shiftX;
    const z = pz * scale;
    return [building.x + x * cos - z * sin, y, building.z + x * sin + z * cos];
  });
}

// Adds the buildings and returns the roof spots where solar panels fit.
function addBuildings(batch) {
  const roofSpots = [];
  const random = createRandom(21);
  for (const building of BUILDINGS) {
    const { w, d, h, shape, style, setbacks = [], lean = 0, x, z, rot } = building;
    const points = outline(shape, w, d);
    const shade = 0.82 + random() * 0.18;
    const tint = (shade * 255) << 16 | (shade * 252) << 8 | (shade * 246);
    const stages = [0, ...setbacks, 1];
    let scale = 1;
    for (let i = 0; i < stages.length - 1; i++) {
      const bottom = GROUND_Y + h * stages[i];
      const top = GROUND_Y + h * stages[i + 1];
      const rings = [placeRing(points, building, bottom, scale)];
      if (lean) {
        for (let s = 1; s <= 8; s++) {
          const t = s / 8;
          rings.push(placeRing(points, building, bottom + (top - bottom) * t, 1 - lean * t * t * 0.6, lean * t * t * 1.6));
        }
      } else {
        rings.push(placeRing(points, building, top, scale));
      }
      const { walls, cap } = loft(rings);
      batch.add(style, walls, tint);
      batch.add('plain', cap, 0xb9b6ad);
      if (i < stages.length - 2) scale *= 0.84;
    }
    if (lean) continue;
    const roof = GROUND_Y + h;
    const coreHeight = 0.35 + random() * 0.5;
    const core = placeRing(outline('box', w * 0.34, d * 0.34), building, roof, scale);
    const { walls, cap } = loft([core, core.map(([cx, , cz]) => [cx, roof + coreHeight, cz])]);
    batch.add('plain', walls, 0x9b9a94);
    batch.add('plain', cap, 0xa9a7a0);
    const reach = shape === 'box' ? 0.8 : 0.6;
    for (let px = -w * reach / 2 + 0.35; px <= w * reach / 2 - 0.3; px += 0.78) {
      for (let pz = -d * reach / 2 + 0.3; pz <= d * reach / 2 - 0.25; pz += 0.6) {
        if (Math.abs(px) < w * 0.17 + 0.4 && Math.abs(pz) < d * 0.17 + 0.3) continue;
        const [spot] = placeRing([[px, pz]], building, roof + 0.14, scale);
        roofSpots.push({ x: spot[0], y: spot[1], z: spot[2], rot });
      }
    }
  }
  return roofSpots;
}

function addMarinaBaySands(batch) {
  const height = 19;
  const slab = (z, length, xAt, thickness) => {
    const rings = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const x = xAt(t);
      const y = GROUND_Y + height * t;
      const half = (length / 2) * (1 - 0.05 * t);
      rings.push([[x - thickness / 2, y, z - half], [x + thickness / 2, y, z - half], [x + thickness / 2, y, z + half], [x - thickness / 2, y, z + half]]);
    }
    return loft(rings);
  };
  [-6, 6, 18].forEach((z, i) => {
    const splay = 4.6 - i * 0.5;
    const west = slab(z, 7.4, (t) => 31.2 + 0.5 * t * t, 1.35);
    const east = slab(z, 7, (t) => 33 + splay * (1 - t) ** 2.1, 1.35);
    batch.add('glass', west.walls, 0xf4f8fa);
    batch.add('silver', east.walls, 0xf2efe8);
    batch.add('plain', west.cap);
    batch.add('plain', east.cap);
    // White fins frame the ends of each tower.
    for (const end of [-3.72, 3.72]) {
      const fin = Array.from({ length: 9 }, (_, n) => {
        const t = n / 8;
        return [30.5 + 0.5 * t * t, GROUND_Y + height * t, z + end * (1 - 0.05 * t)];
      });
      batch.add('plain', tube(curve(fin), 0.16, 12, 5), 0xf3efe6);
    }
    batch.add('dark', at(new BoxGeometry(3.4, 1.6, 6.4), 33.6, GROUND_Y + 0.8, z));
  });

  // The SkyPark: a boat-shaped deck that overhangs the northern tower.
  const deckLength = 35;
  const deck = (y, scale) =>
    Array.from({ length: 40 }, (_, i) => {
      const a = (i / 40) * TAU;
      const along = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8;
      const across = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62;
      const z = 4.6 + along * (deckLength / 2) * (scale * 0.12 + 0.88);
      return [32.4 + across * 2.15 * scale + 0.0035 * (z - 6) ** 2, y, z];
    });
  const base = GROUND_Y + height;
  const { walls, cap } = loft([deck(base - 0.05, 0.55), deck(base + 0.55, 0.92), deck(base + 1, 1), deck(base + 1.25, 1)]);
  batch.add('plain', walls, 0xf1eee7);
  batch.add('plain', cap, 0xcabb9a);
  const roof = base + 1.25;
  batch.add('metal', at(new BoxGeometry(0.6, 0.08, 13), 31.15, roof + 0.05, 9), 0x3fb4cf);
  for (const [z, length] of [[-3, 3.4], [2, 2.6], [18, 3]]) {
    batch.add('plain', at(new BoxGeometry(1.7, 0.7, length), 32.9, roof + 0.35, z), 0xe6e1d6);
  }
  const random = createRandom(8);
  for (let i = 0; i < 46; i++) {
    const z = -8 + random() * 27;
    const x = 32.6 + random() * 1.4 + 0.0035 * (z - 6) ** 2;
    const size = 0.28 + random() * 0.24;
    batch.add('plain', at(new IcosahedronGeometry(size, 1), x, roof + size + 0.1, z), random() < 0.5 ? 0x4f7a3c : 0x64893f);
  }

  // The Shoppes: long curved roofs along the promenade.
  for (const [z, length, high] of [[-3.5, 9, 2.4], [7, 10, 2.8], [18, 10, 2.4]]) {
    const arch = Array.from({ length: 13 }, (_, i) => {
      const a = Math.PI - (i / 12) * Math.PI;
      return [Math.cos(a) * 2.6, Math.sin(a) * high];
    });
    const shape = new Shape(arch.map(([x, y]) => new Vector2(x, y)));
    const hall = new ExtrudeGeometry(shape, { depth: length, bevelEnabled: false });
    batch.add('metal', at(hall, 26.6, GROUND_Y, z - length / 2), 0xb9c7cb);
    for (let r = 0; r <= length; r += 0.9) {
      const rib = arch.map(([x, y]) => [26.6 + x * 1.03, GROUND_Y + y * 1.03, z - length / 2 + r]);
      batch.add('plain', tube(curve(rib), 0.07, 14, 4), 0xf4f1ea);
    }
  }
}

function addArtScienceMuseum(batch) {
  const [cx, cz] = [27, -17];
  const lengths = [4.4, 4.8, 5.3, 5.8, 6, 5.8, 5.3, 4.8, 4.3, 4.1];
  lengths.forEach((length, i) => {
    const angle = (i / lengths.length) * TAU + 0.35;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rings = [];
    for (let s = 0; s <= 10; s++) {
      const t = s / 10;
      const reach = 0.7 + length * t ** 0.9;
      const y = GROUND_Y + 1.1 + length * 0.86 * t ** 2.1;
      const half = 0.35 + 1.28 * t ** 0.75;
      const thick = 0.5 + 0.75 * t;
      // Each cross-section tips outwards as the finger rises.
      const corner = (side, lift) => {
        const r = reach - lift * 0.55 * t;
        return [cx + cos * r - sin * side, y + lift, cz + sin * r + cos * side];
      };
      rings.push([corner(-half * 0.55, 0), corner(half * 0.55, 0), corner(half, thick), corner(-half, thick)]);
    }
    const { walls, cap } = loft(rings);
    batch.add('shell', walls, 0xf5f1e8);
    batch.add('clear', cap, 0x6f98a8);
  });
  batch.add('metal', at(new CylinderGeometry(1.5, 1.1, 1.6, 20), cx, GROUND_Y + 0.8, cz), 0x55666c);
  batch.add('plain', at(new CylinderGeometry(6.4, 6.4, 0.12, 40), cx, GROUND_Y + 0.06, cz), 0x5b7f86);
}

function addSupertrees(batch) {
  const spots = [[66, 8, 7.6], [62, 5.4, 6], [70, 5, 6.4], [62.4, 11.4, 6.6], [69.6, 11.8, 5.6], [66, 14, 5], [66, 2.4, 5.4], [73.6, 9, 4.8], [58.6, 8.4, 5], [80, 24, 6], [83.5, 27, 5], [77, 28, 5.4]];
  for (const [x, z, h] of spots) {
    const top = GROUND_Y + h;
    const trunk = [[0.52, 0], [0.4, h * 0.3], [0.36, h * 0.62], [0.55, h * 0.82], [0.95, h * 0.94]];
    batch.add('plain', at(new LatheGeometry(trunk.map(([r, y]) => new Vector2(r, y)), 14), x, GROUND_Y, z), 0x5d6e42);
    const spread = h * 0.36;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      const point = (r, y) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      const branch = [point(0.42, GROUND_Y + h * 0.5), point(0.62, top - h * 0.16), point(spread * 0.6, top - h * 0.04), point(spread, top + 0.12)];
      batch.add('plain', tube(curve(branch), 0.055, 8, 4), 0xa0567f);
    }
    for (const [r, y] of [[spread, 0.12], [spread * 0.72, -0.02]]) {
      batch.add('plain', at(new TorusGeometry(r, 0.05, 4, 32).rotateX(Math.PI / 2), x, top + y, z), 0xb36a90);
    }
  }
  const walk = [[62, 5.4], [64, 3.4], [66.6, 3.6], [69, 4.6], [70, 5]].map(([x, z]) => [x, GROUND_Y + 3.4, z]);
  batch.add('metal', tube(curve(walk), 0.12, 30, 5), 0xd8a33c);
}

function addConservatories(batch) {
  const domes = [
    { x: 66, z: -14, w: 8, h: 4, d: 5, skew: -1.6 }, // Flower Dome
    { x: 83, z: -12, w: 5.2, h: 6, d: 4.4, skew: 1.6 }, // Cloud Forest
  ];
  for (const { x, z, w, h, d, skew } of domes) {
    const shell = new SphereGeometry(1, 36, 14, 0, TAU, 0, Math.PI / 2).scale(w, h, d);
    const positions = shell.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      positions.setX(i, positions.getX(i) + (skew * positions.getY(i)) / h);
    }
    shell.computeVertexNormals();
    batch.add('clear', at(shell, x, GROUND_Y, z), 0xa9ccd2);
    for (let i = -6; i <= 6; i++) {
      const across = (i / 7) * w;
      const scale = Math.sqrt(1 - (across / w) ** 2);
      const rib = Array.from({ length: 13 }, (_, n) => {
        const a = (n / 12) * Math.PI;
        const y = Math.sin(a) * h * scale;
        return [x + across + (skew * y) / h, GROUND_Y + y * 1.02, z + Math.cos(a) * d * scale * 1.02];
      });
      batch.add('plain', tube(curve(rib), 0.09, 18, 4), 0xf3f1ea);
    }
    batch.add('plain', at(new SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2).scale(w * 0.45, h * 0.6, d * 0.45), x, GROUND_Y, z), 0x4b7440);
  }
}

function addEsplanade(batch) {
  for (const [x, z, w, h, d, turn] of [[-14, -43, 5.2, 3.6, 4, 0.35], [-3, -43, 4.7, 3.2, 3.7, -0.3]]) {
    const place = (geometry) => at(geometry.rotateY(turn), x, GROUND_Y, z);
    batch.add('metal', place(new SphereGeometry(1, 32, 12, 0, TAU, 0, Math.PI / 2).scale(w, h, d)), 0x7d8f92);
    for (let ring = 1; ring < 11; ring++) {
      const polar = (ring / 11) * (Math.PI / 2);
      const count = Math.round(6 + Math.sin(polar) * 30);
      for (let i = 0; i < count; i++) {
        const a = ((i + (ring % 2) / 2) / count) * TAU;
        const normal = new Vector3(Math.sin(polar) * Math.cos(a), Math.cos(polar), Math.sin(polar) * Math.sin(a));
        const spike = new ConeGeometry(0.34, 0.55, 4).rotateX(Math.PI / 2);
        const holder = new Object3D();
        holder.position.set(normal.x * w, normal.y * h, normal.z * d);
        holder.lookAt(holder.position.clone().add(normal));
        holder.updateMatrix();
        batch.add('metal', place(spike.applyMatrix4(holder.matrix)), 0xcfc09a);
      }
    }
  }
  batch.add('silver', at(new BoxGeometry(17, 1.3, 3), -8.5, GROUND_Y + 0.65, -47.4), 0xf0ebe0);
}

function addFlyer(scene, batch, materials) {
  const [x, y, z] = [66, 10.4, -46];
  const radius = 8.4;
  const wheelBatch = createBatch(materials);
  for (const side of [-0.45, 0.45]) {
    wheelBatch.add('plain', at(new TorusGeometry(radius, 0.1, 6, 96), 0, 0, side), 0xf4f3ee);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const side of [-0.45, 0.45]) {
      wheelBatch.add('plain', beam([0, 0, -side], [c * radius, s * radius, side], 0.022, 3), 0xe2e4e2);
    }
    wheelBatch.add('metal', at(new SphereGeometry(0.42, 10, 8).scale(1, 0.8, 1.5), c * (radius + 0.6), s * (radius + 0.6), 0), 0x9fbcc8);
  }
  wheelBatch.add('metal', new CylinderGeometry(0.42, 0.42, 1.8, 14).rotateX(Math.PI / 2), 0xd9dcda);

  const mount = new Group();
  mount.position.set(x, y, z);
  mount.rotation.y = 0.5;
  const wheel = new Group();
  wheelBatch.addTo(wheel);
  // It turns, so a still shadow would be wrong.
  for (const part of wheel.children) part.castShadow = false;
  mount.add(wheel);
  const legs = createBatch(materials);
  for (const side of [-1, 1]) {
    legs.add('plain', beam([0, 0, side * 0.9], [-2.6, GROUND_Y - y, side * 3.2], 0.24, 8), 0xf4f3ee);
    legs.add('plain', beam([0, 0, side * 0.9], [2.6, GROUND_Y - y, side * 3.2], 0.24, 8), 0xf4f3ee);
  }
  legs.addTo(mount);
  scene.add(mount);
  batch.add('silver', at(new CylinderGeometry(5.4, 5.4, 1.3, 32), x, GROUND_Y + 0.65, z), 0xf0ede6);
  batch.add('plain', at(new CylinderGeometry(5.6, 5.6, 0.12, 32), x, GROUND_Y + 1.36, z), 0xd9d5c8);
  return wheel;
}

function addMerlion(batch) {
  // Drawn larger than life so it can be seen from across the bay.
  const [x, z] = [-24.6, -13];
  const white = 0xf6f4ee;
  const y = GROUND_Y;
  batch.add('plain', at(new CylinderGeometry(2.3, 2.5, 0.5, 24), x, y + 0.1, z), 0xc9c0ac);
  batch.add('shell', at(new ConeGeometry(1, 0.7, 14), x, y + 0.65, z), 0xdfe9ea);
  batch.add('plain', tube(curve([[x - 0.9, y + 0.6, z], [x - 0.35, y + 0.75, z], [x - 0.05, y + 1.4, z], [x, y + 2.3, z]]), 0.48, 16, 12), white);
  batch.add('plain', at(new SphereGeometry(0.72, 16, 12).scale(0.9, 1.05, 1), x - 0.12, y + 2.75, z), 0xeeeade);
  batch.add('plain', at(new SphereGeometry(0.5, 14, 10), x + 0.22, y + 2.85, z), white);
  batch.add('plain', at(new BoxGeometry(0.42, 0.32, 0.44), x + 0.66, y + 2.72, z), white);
  for (const side of [-0.38, 0.38]) batch.add('plain', at(new ConeGeometry(0.16, 0.3, 8), x + 0.05, y + 3.45, z + side), white);
  batch.add('plain', at(new ConeGeometry(0.5, 0.9, 4).rotateZ(0.9), x - 1.15, y + 1.05, z), white);
  const jet = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [x + 0.85 + t * 3.6, y + 2.7 + t * 0.5 - t * t * 3.9, z];
  });
  batch.add('clear', tube(curve(jet), 0.13, 20, 7), 0xffffff);
}

function addHelixBridge(batch) {
  const from = [32, -21.5];
  const to = [31, -36];
  const helix = (phase, radius, turns) =>
    curve(Array.from({ length: 90 }, (_, i) => {
      const t = i / 89;
      const a = t * turns * TAU + phase;
      return [from[0] + (to[0] - from[0]) * t + Math.cos(a) * radius, 1.75 + Math.sin(a) * radius, from[1] + (to[1] - from[1]) * t];
    }));
  batch.add('metal', tube(helix(0, 0.85, 7), 0.07, 220, 5), 0xd4dadb);
  batch.add('metal', tube(helix(Math.PI, 0.7, -7), 0.06, 220, 5), 0xc3cbcd);
  batch.add('plain', at(new BoxGeometry(1, 0.14, 15), 31.5, 1.15, -28.7), 0x8b8377);
}

function addFullerton(batch) {
  batch.add('stone', at(new BoxGeometry(5.6, 2.9, 5), -40.5, GROUND_Y + 1.45, -11), 0xfff6e6);
  batch.add('plain', at(new BoxGeometry(5.9, 0.25, 5.3), -40.5, GROUND_Y + 3, -11), 0xe9dfca);
  batch.add('plain', at(new BoxGeometry(3.6, 0.7, 3.2), -40.5, GROUND_Y + 3.4, -11), 0xd8ccb3);
  for (let i = -4; i <= 4; i++) {
    batch.add('plain', at(new CylinderGeometry(0.13, 0.15, 2.3, 8), -37.55, GROUND_Y + 1.35, -11 + i * 0.54), 0xf3ead7);
  }
}

function addSolarPanels(scene, spots) {
  const material = new MeshStandardMaterial({ color: 0x1d3f77, roughness: 0.18, metalness: 0.55 });
  const panels = new InstancedMesh(new BoxGeometry(0.68, 0.04, 0.46).rotateX(-0.22), material, spots.length);
  const holder = new Object3D();
  shuffle(spots, createRandom(33)).forEach((spot, i) => {
    holder.position.set(spot.x, spot.y, spot.z);
    holder.rotation.y = -spot.rot;
    holder.updateMatrix();
    panels.setMatrixAt(i, holder.matrix);
  });
  panels.computeBoundingSphere();
  panels.count = 0;
  scene.add(panels);
  return (share) => {
    panels.count = Math.round(spots.length * share);
  };
}

export function addLandmarks(world) {
  const { scene } = world;
  const materials = createMaterials();
  const batch = createBatch(materials);
  addLand(scene);
  const roofSpots = addBuildings(batch);
  addMarinaBaySands(batch);
  addArtScienceMuseum(batch);
  addSupertrees(batch);
  addConservatories(batch);
  addEsplanade(batch);
  addMerlion(batch);
  addHelixBridge(batch);
  addFullerton(batch);
  const wheel = addFlyer(scene, batch, materials);
  const buildings = batch.addTo(scene);
  world.onFrame((seconds) => {
    wheel.rotation.z += seconds * 0.03;
  });
  return { buildings, setSolar: addSolarPanels(scene, roofSpots) };
}

// Geometry helpers. Every piece is non-indexed with position, normal, uv and
// colour, so pieces that share a material can be merged into one draw call.
import { BufferAttribute, BufferGeometry, Color, Mesh, TubeGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function fromTriangles(positions, uvs) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.computeVertexNormals();
  return geometry;
}

// Outlines are [x, z] rings ordered from +x towards +z.
export function outline(shape, w, d) {
  const x = w / 2;
  const z = d / 2;
  const ring = (count, start = 0) =>
    Array.from({ length: count }, (_, i) => {
      const a = start + (i / count) * Math.PI * 2;
      return [Math.cos(a) * x, Math.sin(a) * z];
    });
  switch (shape) {
    case 'ellipse': return ring(24);
    case 'octagon': return ring(8, Math.PI / 8);
    case 'triangle': return [[-x, -z], [x, -z], [x * 0.75, z * 0.1], [-x * 0.5, z], [-x, z]];
    case 'chamfer': {
      const c = Math.min(x, z) * 0.35;
      return [[-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z], [-x + c, z], [-x, z - c], [-x, -z + c]];
    }
    default: return [[-x, -z], [x, -z], [x, z], [-x, z]];
  }
}

// Joins matching rings of [x, y, z] points into walls, with a flat cap on top.
export function loft(rings) {
  const positions = [];
  const uvs = [];
  const count = rings[0].length;
  for (let level = 0; level < rings.length - 1; level++) {
    let along = 0;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const a = rings[level][i];
      const b = rings[level][j];
      const c = rings[level + 1][j];
      const d = rings[level + 1][i];
      const next = along + Math.hypot(b[0] - a[0], b[2] - a[2]);
      positions.push(...a, ...d, ...c, ...a, ...c, ...b);
      uvs.push(along, a[1], along, d[1], next, c[1], along, a[1], next, c[1], next, b[1]);
      along = next;
    }
  }
  const top = rings.at(-1);
  const capPositions = [];
  const capUvs = [];
  for (let i = 1; i < count - 1; i++) {
    for (const p of [top[0], top[i + 1], top[i]]) {
      capPositions.push(...p);
      capUvs.push(p[0], p[2]);
    }
  }
  return { walls: fromTriangles(positions, uvs), cap: fromTriangles(capPositions, capUvs) };
}

export function tube(points, radius, segments = 24, sides = 6, closed = false) {
  return new TubeGeometry(points, segments, radius, sides, closed);
}

// Collects geometry by material and merges it into a few meshes.
export function createBatch(materials) {
  const pieces = new Map();
  return {
    add(material, geometry, color = 0xffffff) {
      const piece = geometry.index ? geometry.toNonIndexed() : geometry;
      const { r, g, b } = new Color(color);
      const count = piece.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
      piece.setAttribute('color', new BufferAttribute(colors, 3));
      if (!pieces.has(material)) pieces.set(material, []);
      pieces.get(material).push(piece);
    },
    addTo(parent) {
      const meshes = [];
      for (const [name, geometries] of pieces) {
        const mesh = new Mesh(mergeGeometries(geometries), materials[name]);
        mesh.castShadow = !materials[name].transparent;
        mesh.receiveShadow = true;
        parent.add(mesh);
        meshes.push(mesh);
      }
      return meshes;
    },
  };
}

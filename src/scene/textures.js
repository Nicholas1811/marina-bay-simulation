// Every texture is drawn in code, so the page needs no image files.
import { CanvasTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { ROAD_LINES, SHORELINE, MAP_SIZE, distanceToShore, isGarden, isLand } from './layout.js';
import { createRandom } from './random.js';

function canvas(width, height, draw) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  draw(element.getContext('2d'));
  return element;
}

function texture(element, { color = false, repeat } = {}) {
  const result = new CanvasTexture(element);
  if (color) result.colorSpace = SRGBColorSpace;
  if (repeat) {
    result.wrapS = result.wrapT = RepeatWrapping;
    result.repeat.set(1 / repeat[0], 1 / repeat[1]);
  }
  result.anisotropy = 8;
  return result;
}

const FACADES = {
  glass: { wall: '#8fa3ad', window: [74, 112, 132], gapX: 0.07, gapY: 0.13, lit: 0.02 },
  dark: { wall: '#4e565b', window: [40, 56, 66], gapX: 0.12, gapY: 0.18, lit: 0.03 },
  silver: { wall: '#c9cdca', window: [92, 118, 130], gapX: 0.1, gapY: 0.42, lit: 0.02 },
  stone: { wall: '#d4c8b4', window: [70, 84, 92], gapX: 0.42, gapY: 0.4, lit: 0.03 },
};

// One tile covers 16 windows by 32 floors.
export function facadeTextures(name) {
  const { wall, window, gapX, gapY, lit } = FACADES[name];
  const random = createRandom(name.length * 97);
  const size = 1024;
  const cw = size / 16;
  const ch = size / 32;
  const cells = [];
  for (let row = 0; row < 32; row++) {
    for (let col = 0; col < 16; col++) {
      cells.push({
        rect: [col * cw + (cw * gapX) / 2, row * ch + (ch * gapY) / 2, cw * (1 - gapX), ch * (1 - gapY)],
        shade: 0.88 + random() * 0.24,
        lit: random() < lit,
      });
    }
  }
  const paint = (background, colorOf) =>
    canvas(size, size, (g) => {
      g.fillStyle = background;
      g.fillRect(0, 0, size, size);
      for (const cell of cells) {
        g.fillStyle = colorOf(cell);
        g.fillRect(...cell.rect);
      }
    });
  const repeat = [16 * 0.27, 32 * 0.33];
  return {
    map: texture(paint(wall, (c) => `rgb(${window.map((v) => Math.round(v * c.shade)).join()})`), { color: true, repeat }),
    emissiveMap: texture(paint('#000', (c) => (c.lit ? '#ffc27a' : '#000')), { color: true, repeat }),
    // Green is roughness and blue is metalness: windows reflect, walls do not.
    surfaceMap: texture(paint('rgb(0,200,0)', () => 'rgb(0,38,190)'), { repeat }),
  };
}

export function groundTexture() {
  const size = 2048;
  const random = createRandom(9);
  const px = (v) => ((v + MAP_SIZE / 2) / MAP_SIZE) * size;
  const scale = size / MAP_SIZE;
  const element = canvas(size, size, (g) => {
    g.fillStyle = '#a7a698';
    g.fillRect(0, 0, size, size);
    // Minor streets
    g.strokeStyle = '#7f8283';
    g.lineWidth = 0.8 * scale;
    for (let v = -MAP_SIZE / 2 + 4; v < MAP_SIZE / 2; v += 11) {
      g.beginPath();
      g.moveTo(px(v), 0);
      g.lineTo(px(v), size);
      g.moveTo(0, px(v));
      g.lineTo(size, px(v));
      g.stroke();
    }
    // Gardens, lawns and planting
    for (let i = 0; i < 9000; i++) {
      const x = (random() - 0.5) * MAP_SIZE;
      const z = (random() - 0.5) * MAP_SIZE;
      const garden = isGarden(x, z) || (x > 40 && z > -80);
      if (!isLand(x, z) || (!garden && random() < 0.72)) continue;
      const shore = distanceToShore(x, z);
      if (shore < 2.4) continue;
      const shade = random();
      g.fillStyle = `rgba(${92 + shade * 34},${118 + shade * 30},${66 + shade * 18},${garden ? 0.9 : 0.55})`;
      g.beginPath();
      const r = Math.min((garden ? 1.5 + random() * 4 : 0.6 + random() * 2), shore - 1.2) * scale;
      g.ellipse(px(x), px(z), r, r * (0.6 + random() * 0.4), random() * 3, 0, 7);
      g.fill();
    }
    // Garden paths
    g.strokeStyle = '#cfc3a6';
    g.lineWidth = 0.7 * scale;
    for (const [x, z, r] of [[66, 8, 8], [66, 8, 12.5], [78, 26, 9], [64, 40, 8], [84, 6, 6]]) {
      g.beginPath();
      g.ellipse(px(x), px(z), r * scale, r * scale * 0.8, 0.4, 0, 7);
      g.stroke();
    }
    // Pavements beside the six main roads
    g.lineCap = 'round';
    g.strokeStyle = '#c2bba9';
    g.lineWidth = 4.6 * scale;
    for (const road of ROAD_LINES) {
      g.beginPath();
      road.getSpacedPoints(60).forEach((p) => g.lineTo(px(p.x), px(p.z)));
      g.stroke();
    }
    // Waterfront promenade
    g.lineJoin = 'round';
    for (const [width, color] of [[4.4, '#cdbf9f'], [3.2, '#d8ccb0'], [0.6, '#efe7d6']]) {
      g.strokeStyle = color;
      g.lineWidth = width * scale;
      g.beginPath();
      SHORELINE.forEach(([x, z]) => g.lineTo(px(x), px(z)));
      g.closePath();
      g.stroke();
    }
    // Fine grain
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = random() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)';
      g.fillRect(random() * size, random() * size, 2, 2);
    }
  });
  return texture(element, { color: true });
}

// A seamless ripple pattern made from waves that repeat across the tile.
export function rippleNormals() {
  const size = 256;
  const random = createRandom(4);
  const waves = Array.from({ length: 34 }, () => {
    const fx = Math.round((random() - 0.5) * 34);
    const fy = Math.round((random() - 0.5) * 34);
    return { fx, fy, phase: random() * 7, height: 1 / (3 + Math.hypot(fx, fy)) };
  });
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const slope = Math.cos(((x * w.fx + y * w.fy) / size) * Math.PI * 2 + w.phase) * w.height;
        dx += slope * w.fx;
        dy += slope * w.fy;
      }
      const nx = dx * 0.13;
      const ny = dy * 0.13;
      const length = Math.hypot(nx, ny, 1);
      data.set([(nx / length) * 127 + 128, (ny / length) * 127 + 128, 127 / length + 128, 255], (y * size + x) * 4);
    }
  }
  const result = new DataTexture(data, size, size);
  result.wrapS = result.wrapT = RepeatWrapping;
  result.minFilter = LinearMipmapLinearFilter;
  result.magFilter = LinearFilter;
  result.generateMipmaps = true;
  result.needsUpdate = true;
  return result;
}

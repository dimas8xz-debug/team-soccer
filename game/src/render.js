// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Canvas
// shapes and text for the pitch, players, ball, HUD and panels. Text that holds a number is
// rebuilt only when the number changes, so a frame allocates nothing.
import { BALL_R, CENTRE, FIELD, FONT, GOAL, MATCH_SECONDS, PALETTE, PITCH, PLAYER, PLAYER_R, TEAMS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, top: 150, line: 34, bottom: 76 };
const MOUTH_TOP = CENTRE.y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE.y + GOAL.mouth / 2;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds - 1e-6));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const bestLabel = cachedLabel('Gol terbanyak: ');
  const finalLabel = cachedLabel('');

  // Pre-rendered grass: mowing bands with soft centres, worn patches and thousands of
  // grass blades, painted once into an offscreen canvas (seeded, so every load looks
  // the same) so each frame costs a single drawImage.
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = PITCH.width;
  grassCanvas.height = PITCH.height;
  (function paintGrass() {
    const g = grassCanvas.getContext('2d');
    const rnd = createRandom(20261208);
    // Base: gentle top-to-bottom light falloff.
    const base = g.createLinearGradient(0, 0, 0, PITCH.height);
    base.addColorStop(0, '#47bd59');
    base.addColorStop(0.5, '#38ab4b');
    base.addColorStop(1, '#2c9440');
    g.fillStyle = base;
    g.fillRect(0, 0, PITCH.width, PITCH.height);
    // Mowing bands: alternating greens, each band lighter in its middle so the stripe
    // reads as mown grass rather than a flat colour block. Each band gets a slightly
    // different brightness and a hair of horizontal wobble, like a real mowing pass.
    const bands = 10;
    const bw = PITCH.width / bands;
    for (let i = 0; i < bands; i += 1) {
      const jitter = 0.48 + rnd() * 0.14;
      const x0 = i * bw + (rnd() - 0.5) * 4;
      const grad = g.createLinearGradient(x0, 0, x0 + bw, 0);
      const light = i % 2 === 0;
      grad.addColorStop(0, light ? `rgba(88,205,110,${jitter})` : `rgba(38,148,64,${jitter})`);
      grad.addColorStop(0.5, light ? `rgba(102,220,124,${jitter})` : `rgba(48,164,74,${jitter})`);
      grad.addColorStop(1, light ? `rgba(88,205,110,${jitter})` : `rgba(38,148,64,${jitter})`);
      g.fillStyle = grad;
      g.fillRect(x0, 0, bw + 2, PITCH.height);
    }
    // Large-scale mottling: broad soft washes so the green is never one flat tone.
    for (let i = 0; i < 9; i += 1) {
      const px = rnd() * PITCH.width;
      const py = rnd() * PITCH.height;
      const pr = 180 + rnd() * 260;
      const wash = g.createRadialGradient(px, py, 0, px, py, pr);
      wash.addColorStop(0, rnd() < 0.5 ? 'rgba(20,110,50,0.10)' : 'rgba(150,215,110,0.09)');
      wash.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = wash;
      g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
    // Worn patches: soft blotches — darker green, sun-bleached light green, and a few
    // dry yellowish spots, like a real pitch after a season of play.
    const patchColors = ['rgba(18,90,38,0.10)', 'rgba(140,220,110,0.08)', 'rgba(190,175,90,0.09)', 'rgba(30,120,55,0.09)'];
    for (let i = 0; i < 30; i += 1) {
      const px = rnd() * PITCH.width;
      const py = rnd() * PITCH.height;
      const pr = 40 + rnd() * 130;
      const patch = g.createRadialGradient(px, py, 0, px, py, pr);
      patch.addColorStop(0, patchColors[(rnd() * patchColors.length) | 0]);
      patch.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = patch;
      g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
    // Grass blades: short strokes, mostly upright with a slight lean, in a range of greens.
    const bladeColors = ['#5ccb6e', '#2f9e44', '#7edb8b', '#1f8034', '#93e39a', '#3fb554', '#a8d94e', '#c9e265'];
    g.lineWidth = 1;
    for (let i = 0; i < 11000; i += 1) {
      const bx = rnd() * PITCH.width;
      const by = rnd() * PITCH.height;
      const len = 3 + rnd() * 5;
      const lean = (rnd() - 0.5) * 1.6;
      g.strokeStyle = bladeColors[(rnd() * bladeColors.length) | 0];
      g.globalAlpha = 0.10 + rnd() * 0.22;
      g.beginPath();
      g.moveTo(bx, by);
      g.lineTo(bx + lean, by - len);
      g.stroke();
    }
    g.globalAlpha = 1;
    // Fine grain: faint speckles so the turf never looks like smooth plastic.
    for (let i = 0; i < 2200; i += 1) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(0,60,20,0.10)' : 'rgba(200,240,150,0.10)';
      g.fillRect(rnd() * PITCH.width, rnd() * PITCH.height, 1.4, 1.4);
    }
    // Bare specks where play wears the turf most: centre and the penalty spots.
    const cx = PITCH.width / 2;
    const cy = PITCH.height / 2;
    for (const [sx, sy] of [[cx, cy], [105, cy], [PITCH.width - 105, cy]]) {
      for (let i = 0; i < 26; i += 1) {
        const ox = (rnd() - 0.5) * 70;
        const oy = (rnd() - 0.5) * 46;
        g.fillStyle = 'rgba(150,125,70,0.10)';
        g.fillRect(sx + ox, sy + oy, 2, 2);
      }
    }
  })();

  // Pre-rendered stadium: tiered seating with seated spectators (heads and bodies, not
  // dots), a roof canopy, a fence between the stands and the pitch, and four floodlight
  // masts — painted once into an offscreen canvas (seeded, so every load looks the same)
  // so each frame costs a single drawImage.
  const standsCanvas = document.createElement('canvas');
  standsCanvas.width = FIELD.width;
  standsCanvas.height = FIELD.height;
  (function paintStands() {
    const s = standsCanvas.getContext('2d');
    const rnd = createRandom(20261209);
    const skins = ['#f0c08a', '#e0ac69', '#c68642', '#8d5524', '#f6d5a0'];
    const shirts = ['#f2c94c', '#e63946', '#5b8cff', '#f8fafc', '#ff8c42', '#3cb54e', '#b565d8', '#e2e8f0', '#f472b6', '#22d3ee', '#f97316', '#84cc16'];
    const tierColors = ['#22303e', '#1b2632', '#263444', '#1e2a38', '#283748'];

    // One side of stands in the side margin: roof along the outer edge, five tiers of
    // seats, and a low wall between the stands and the pitch.
    function standsSide(isRight) {
      // Roof canopy: dark band along the outer edge, lighter front edge, support columns.
      const rx = isRight ? FIELD.width - 10 : 0;
      s.fillStyle = '#0d141d';
      s.fillRect(rx, 60, 10, 600);
      s.fillStyle = 'rgba(255,255,255,0.30)';
      s.fillRect(isRight ? FIELD.width - 10 : 8, 60, 2, 600);
      s.fillStyle = 'rgba(0,0,0,0.4)';
      s.fillRect(isRight ? FIELD.width - 12 : 10, 60, 2, 600);
      s.fillStyle = '#39424e';
      for (let cy = 110; cy < 660; cy += 110) {
        s.fillRect(isRight ? FIELD.width - 8 : 2, cy, 6, 14);
      }
      // Five tiers. Each tier is a concrete band with a seat-back shadow at its top edge
      // and a row of seated spectators: head + shoulders, varied skin and shirt colours,
      // a few empty seats, a few fans with their arms raised.
      for (let t = 0; t < 5; t += 1) {
        const tx = isRight ? FIELD.width - 10 - (t + 1) * 11 : 10 + t * 11;
        s.fillStyle = tierColors[t];
        s.fillRect(tx, 60, 11, 600);
        s.fillStyle = 'rgba(0,0,0,0.35)';
        s.fillRect(tx, 60, 11, 3);
        s.fillStyle = 'rgba(255,255,255,0.10)';
        s.fillRect(tx, 63, 11, 2);
        for (let y = 74; y < 652; y += 9) {
          if (rnd() < 0.14) continue; // empty seat
          const sx = tx + 2.5 + rnd() * 6;
          const shirt = shirts[(rnd() * shirts.length) | 0];
          const skin = skins[(rnd() * skins.length) | 0];
          s.fillStyle = shirt;
          s.beginPath();
          s.arc(sx, y + 3, 2.8, 0, Math.PI * 2);
          s.fill();
          s.fillStyle = skin;
          s.beginPath();
          s.arc(sx, y - 1, 2.1, 0, Math.PI * 2);
          s.fill();
          if (rnd() < 0.08) {
            s.strokeStyle = skin;
            s.lineWidth = 1.2;
            s.beginPath();
            s.moveTo(sx - 2.4, y + 2);
            s.lineTo(sx - 4, y - 3);
            s.moveTo(sx + 2.4, y + 2);
            s.lineTo(sx + 4, y - 3);
            s.stroke();
          }
          const variety = rnd();
          if (variety < 0.06) {
            // A cap: a coloured half-circle on the head.
            s.fillStyle = shirts[(rnd() * shirts.length) | 0];
            s.beginPath();
            s.arc(sx, y - 1.6, 2.2, Math.PI, 0);
            s.fill();
            s.fillRect(sx - 2.2, y - 1.6, 4.4, 1);
          } else if (variety < 0.09) {
            // A little flag on a stick, waved above the crowd.
            s.strokeStyle = '#d1d5db';
            s.lineWidth = 1;
            s.beginPath();
            s.moveTo(sx + 3, y + 2);
            s.lineTo(sx + 3, y - 7);
            s.stroke();
            s.fillStyle = shirts[(rnd() * shirts.length) | 0];
            s.beginPath();
            s.moveTo(sx + 3, y - 7);
            s.lineTo(sx + 8, y - 5.4);
            s.lineTo(sx + 3, y - 3.8);
            s.closePath();
            s.fill();
          }
        }
      }
      // Low wall between the stands and the pitch, with posts.
      const wx = isRight ? PITCH.x + PITCH.width : PITCH.x - 5;
      s.fillStyle = '#cbd5e1';
      s.fillRect(wx, 60, 5, 600);
      s.fillStyle = 'rgba(0,0,0,0.25)';
      s.fillRect(wx, 60, 5, 2);
      s.fillStyle = '#64748b';
      for (let py = 80; py < 660; py += 45) {
        s.fillRect(wx + 1, py, 3, 6);
      }
    }
    standsSide(false);
    standsSide(true);

    // Four floodlight masts at the field corners: a tall pole, a lamp head with a grid
    // of bulbs, a halo, and a soft cone of light washing toward the pitch. The top two
    // sit below the HUD text line so their lamp heads never cover the title or the best score.
    for (const [mx, my, down] of [[24, 52, true], [FIELD.width - 24, 52, true], [24, 690, false], [FIELD.width - 24, 690, false]]) {
      // Light cone toward the pitch centre, drawn first so the mast sits on top of it.
      const dx = CENTRE.x - mx;
      const dy = CENTRE.y - my;
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      const px = -uy;
      const py = ux;
      const bx = mx + ux * 230;
      const by = my + uy * 230;
      const cone = s.createLinearGradient(mx, my, bx, by);
      cone.addColorStop(0, 'rgba(255,246,200,0.07)');
      cone.addColorStop(1, 'rgba(255,246,200,0)');
      s.fillStyle = cone;
      s.beginPath();
      s.moveTo(mx, my);
      s.lineTo(bx + px * 58, by + py * 58);
      s.lineTo(bx - px * 58, by - py * 58);
      s.closePath();
      s.fill();
      // Halo.
      const halo = s.createRadialGradient(mx, my, 2, mx, my, 30);
      halo.addColorStop(0, 'rgba(255,244,180,0.22)');
      halo.addColorStop(1, 'rgba(255,244,180,0)');
      s.fillStyle = halo;
      s.beginPath();
      s.arc(mx, my, 30, 0, Math.PI * 2);
      s.fill();
      // Pole.
      s.fillStyle = '#3f4a56';
      if (down) s.fillRect(mx - 1.5, 4, 3, my - 10);
      else s.fillRect(mx - 1.5, my + 6, 3, 716 - my - 6);
      // Lamp head with a 3x2 grid of bulbs.
      s.fillStyle = '#1f2937';
      s.fillRect(mx - 11, my - 6, 22, 12);
      for (let bx2 = -7; bx2 <= 7; bx2 += 7) {
        for (let by2 = -3; by2 <= 3; by2 += 6) {
          s.fillStyle = '#fff7cc';
          s.beginPath();
          s.arc(mx + bx2, my + by2, 2.4, 0, Math.PI * 2);
          s.fill();
        }
      }
    }
  })();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawPitch() {
    // Pre-rendered grass texture: blades, mowing bands and worn patches.
    context.drawImage(grassCanvas, PITCH.x, PITCH.y);
    // Floodlight falloff: brighter in the middle, gently darker toward the edges.
    const light = context.createRadialGradient(CENTRE.x, CENTRE.y, 80, CENTRE.x, CENTRE.y, 720);
    light.addColorStop(0, 'rgba(255,255,240,0.13)');
    light.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = light;
    context.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Directional light: the floodlights on the left throw a little more light, so the
    // pitch is brightest at the top-left and falls off toward the bottom-right corner.
    const dirLight = context.createLinearGradient(PITCH.x, PITCH.y, PITCH.x + PITCH.width, PITCH.y + PITCH.height);
    dirLight.addColorStop(0, 'rgba(255,255,235,0.06)');
    dirLight.addColorStop(1, 'rgba(0,20,40,0.06)');
    context.fillStyle = dirLight;
    context.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Soft inner shadow at the edges so the pitch reads as a raised surface, not a flat board.
    function edgeShade(x, y, w, h, grad) {
      context.fillStyle = grad;
      context.fillRect(x, y, w, h);
    }
    let eg = context.createLinearGradient(0, PITCH.y, 0, PITCH.y + 46);
    eg.addColorStop(0, 'rgba(0,0,0,0.20)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    edgeShade(PITCH.x, PITCH.y, PITCH.width, 46, eg);
    eg = context.createLinearGradient(0, PITCH.y + PITCH.height, 0, PITCH.y + PITCH.height - 46);
    eg.addColorStop(0, 'rgba(0,0,0,0.20)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    edgeShade(PITCH.x, PITCH.y + PITCH.height - 46, PITCH.width, 46, eg);
    eg = context.createLinearGradient(PITCH.x, 0, PITCH.x + 46, 0);
    eg.addColorStop(0, 'rgba(0,0,0,0.18)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    edgeShade(PITCH.x, PITCH.y, 46, PITCH.height, eg);
    eg = context.createLinearGradient(PITCH.x + PITCH.width, 0, PITCH.x + PITCH.width - 46, 0);
    eg.addColorStop(0, 'rgba(0,0,0,0.18)');
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    edgeShade(PITCH.x + PITCH.width - 46, PITCH.y, 46, PITCH.height, eg);
    // The stadium: tiered stands with seated spectators, roof, fence and floodlight masts.
    context.drawImage(standsCanvas, 0, 0);
    // Soft vignette over the field: the corners fall gently darker so the pitch reads
    // as a lit bowl under the floodlights, not a flat board.
    const vig = context.createRadialGradient(CENTRE.x, CENTRE.y, 300, CENTRE.x, CENTRE.y, 780);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.10)');
    context.fillStyle = vig;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Ad boards: top (beside the scoreboard) and full-width bottom.
    const boards = ['TEAM SOCCER', 'MAKE.FUN', 'NUSANTARA', 'GOOOL!', 'SEPAK BOLA', '⚽'];
    const boardColors = ['#123a5c', '#5b21b6', '#b45309', '#166534', '#7f1d1d', '#0f766e'];
    function adBoard(x, y, w, label, color) {
      context.fillStyle = color;
      context.fillRect(x, y, w, 12);
      context.fillStyle = 'rgba(255,255,255,0.92)';
      context.font = 'bold 9px ' + FONT;
      context.textAlign = 'center';
      context.fillText(label, x + w / 2, y + 9.5);
    }
    const topSeg = 185;
    for (let i = 0; i < 2; i += 1) {
      adBoard(PITCH.x + i * topSeg, 44, topSeg - 4, boards[i], boardColors[i]);
      adBoard(PITCH.x + PITCH.width - (i + 1) * topSeg, 44, topSeg - 4, boards[4 - i], boardColors[4 - i]);
    }
    const botSeg = PITCH.width / 4;
    for (let i = 0; i < 4; i += 1) {
      adBoard(PITCH.x + i * botSeg, 664, botSeg - 4, boards[(i + 2) % boards.length], boardColors[(i + 2) % boardColors.length]);
    }
    // Goals: real goal frames, not just white lines. Each goal is a net box behind its
    // goal line: a dark interior with depth shading, a cross-hatched mesh, white posts
    // and a crossbar along the mouth with shadows, so the goal reads as a 3D frame.
    for (const side of [-1, 1]) {
      const gx = side === -1 ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
      const gx2 = side === -1 ? PITCH.x : PITCH.x + PITCH.width;
      // Soft shadow of the frame on the ground, thrown toward the bottom-right.
      context.fillStyle = 'rgba(0,0,0,0.22)';
      context.fillRect(gx + 2, MOUTH_TOP + 3, GOAL.depth, GOAL.mouth);
      // Net interior: darker at the back wall so the box has depth.
      const netGrad = context.createLinearGradient(gx, 0, gx2, 0);
      if (side === -1) {
        netGrad.addColorStop(0, 'rgba(10,40,18,0.55)');
        netGrad.addColorStop(1, 'rgba(20,70,32,0.18)');
      } else {
        netGrad.addColorStop(0, 'rgba(20,70,32,0.18)');
        netGrad.addColorStop(1, 'rgba(10,40,18,0.55)');
      }
      context.fillStyle = netGrad;
      context.fillRect(gx, MOUTH_TOP, GOAL.depth, GOAL.mouth);
      // Mesh: vertical + horizontal grid, plus a diagonal cross-hatch for depth.
      context.strokeStyle = 'rgba(255,255,255,0.55)';
      context.lineWidth = 1;
      for (let gy = MOUTH_TOP + 12; gy < MOUTH_BOTTOM; gy += 12) {
        context.beginPath();
        context.moveTo(gx, gy);
        context.lineTo(gx + GOAL.depth, gy);
        context.stroke();
      }
      for (let nx = gx + 7; nx < gx + GOAL.depth; nx += 7) {
        context.beginPath();
        context.moveTo(nx, MOUTH_TOP);
        context.lineTo(nx, MOUTH_BOTTOM);
        context.stroke();
      }
      context.strokeStyle = 'rgba(255,255,255,0.28)';
      for (let gy = MOUTH_TOP - GOAL.depth; gy < MOUTH_BOTTOM; gy += 12) {
        context.beginPath();
        context.moveTo(gx, gy);
        context.lineTo(gx + GOAL.depth, gy + GOAL.depth);
        context.stroke();
        context.beginPath();
        context.moveTo(gx, gy + GOAL.depth);
        context.lineTo(gx + GOAL.depth, gy);
        context.stroke();
      }
      // Back wall and side edges of the net, drawn a touch brighter.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gx, MOUTH_TOP);
      context.lineTo(gx, MOUTH_BOTTOM);
      context.stroke();
      context.strokeStyle = 'rgba(255,255,255,0.45)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(gx, MOUTH_TOP);
      context.lineTo(gx2, MOUTH_TOP);
      context.moveTo(gx, MOUTH_BOTTOM);
      context.lineTo(gx2, MOUTH_BOTTOM);
      context.stroke();
      // Crossbar: a thick white bar along the mouth on the goal line, with a shadow.
      context.fillStyle = 'rgba(0,0,0,0.30)';
      context.fillRect(gx2 - 2 + 2, MOUTH_TOP - 2 + 3, 6, GOAL.mouth + 4);
      context.fillStyle = '#f8fafc';
      context.fillRect(gx2 - 2, MOUTH_TOP - 2, 5, GOAL.mouth + 4);
      context.strokeStyle = 'rgba(0,0,0,0.35)';
      context.lineWidth = 1;
      context.strokeRect(gx2 - 2, MOUTH_TOP - 2, 5, GOAL.mouth + 4);
    }
    // White markings: each line is stroked twice (dark underlay, then white) so it stays
    // crisp against the grass.
    function mark(build) {
      context.beginPath();
      build();
      context.strokeStyle = 'rgba(6,50,20,0.45)';
      context.lineWidth = 7.5;
      context.stroke();
      context.strokeStyle = PALETTE.line;
      context.lineWidth = 4.5;
      context.stroke();
    }
    function spot(x, y, r) {
      context.fillStyle = 'rgba(6,50,20,0.45)';
      context.beginPath();
      context.arc(x, y, r + 2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.line;
      context.beginPath();
      context.arc(x, y, r, 0, Math.PI * 2);
      context.fill();
    }
    // Outline, halfway line, centre circle and spot.
    mark(() => {
      context.rect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    });
    mark(() => {
      context.moveTo(CENTRE.x, PITCH.y);
      context.lineTo(CENTRE.x, PITCH.y + PITCH.height);
    });
    mark(() => {
      context.arc(CENTRE.x, CENTRE.y, 80, 0, Math.PI * 2);
    });
    spot(CENTRE.x, CENTRE.y, 5);
    // Penalty and goal boxes, penalty arcs (the "D") and penalty spots, both ends.
    for (const side of [-1, 1]) {
      const bx = side === -1 ? PITCH.x : PITCH.x + PITCH.width - 150;
      const gx = side === -1 ? PITCH.x : PITCH.x + PITCH.width - 60;
      mark(() => {
        context.rect(bx, CENTRE.y - 160, 150, 320);
      });
      mark(() => {
        context.rect(gx, CENTRE.y - 100, 60, 200);
      });
      const spotX = side === -1 ? PITCH.x + 105 : PITCH.x + PITCH.width - 105;
      mark(() => {
        if (side === -1) context.arc(spotX, CENTRE.y, 90, -Math.PI / 3, Math.PI / 3);
        else context.arc(spotX, CENTRE.y, 90, (2 * Math.PI) / 3, (4 * Math.PI) / 3);
      });
      spot(spotX, CENTRE.y, 5);
    }
    // Corner arcs.
    mark(() => {
      for (const [cx, cy, a0] of [
        [PITCH.x, PITCH.y, 0],
        [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
        [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
        [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
      ]) {
        context.moveTo(cx + Math.cos(a0) * 18, cy + Math.sin(a0) * 18);
        context.arc(cx, cy, 18, a0, a0 + Math.PI / 2);
      }
    });
    // Posts: chunky white cylinders with a dark outline and a drop shadow.
    for (const [px, py] of [
      [PITCH.x, MOUTH_TOP], [PITCH.x, MOUTH_BOTTOM],
      [PITCH.x + PITCH.width, MOUTH_TOP], [PITCH.x + PITCH.width, MOUTH_BOTTOM],
    ]) {
      context.fillStyle = 'rgba(0,0,0,0.35)';
      context.beginPath();
      context.arc(px + 2, py + 3, GOAL.post + 1.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.white;
      context.beginPath();
      context.arc(px, py, GOAL.post + 1.5, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.4)';
      context.lineWidth = 1.2;
      context.stroke();
      context.fillStyle = 'rgba(255,255,255,0.85)';
      context.beginPath();
      context.arc(px - 1.5, py - 1.5, 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  // Ball roll: the pentagon pattern turns as the ball travels, so it reads as rolling
  // rather than sliding. Teleports (kickoff resets) do not spin it.
  let rollAngle = 0;
  let prevBallX = null;
  let prevBallY = null;

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (prevBallX !== null) {
      const moved = Math.hypot(ball.x - prevBallX, ball.y - prevBallY);
      if (moved < 100) rollAngle += (moved / BALL_R) * (ball.x >= prevBallX ? 1 : -1);
    }
    prevBallX = ball.x;
    prevBallY = ball.y;
    // Shadow: offset toward the bottom-right, stretched along the ball's motion when
    // it flies, so a hard shot reads as lifting off the grass.
    const stretch = 1 + Math.min(speed, 700) / 1400;
    const shadowAngle = speed > 60 ? Math.atan2(ball.vy, ball.vx) : 0;
    context.save();
    context.translate(ball.x + 4, ball.y + 7);
    context.rotate(shadowAngle);
    context.scale(stretch, 1);
    context.fillStyle = 'rgba(0,0,0,0.20)';
    context.beginPath();
    context.ellipse(0, 0, BALL_R + 3, (BALL_R + 3) * 0.62, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.38)';
    context.beginPath();
    context.ellipse(0, 0, BALL_R, BALL_R * 0.62, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // The ball: white with a soft rim, a black centre pentagon and five pentagon
    // patches around it that turn with the roll, like a real match ball.
    const baseGrad = context.createRadialGradient(ball.x - 4, ball.y - 5, 2, ball.x, ball.y, BALL_R + 1);
    baseGrad.addColorStop(0, '#ffffff');
    baseGrad.addColorStop(0.7, '#eef2f5');
    baseGrad.addColorStop(1, '#c3ccd4');
    context.fillStyle = baseGrad;
    context.beginPath();
    context.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.45)';
    context.lineWidth = 1.2;
    context.stroke();
    function pentagon(cx, cy, r, rot) {
      context.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = rot + (i * Math.PI * 2) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
    }
    context.fillStyle = PALETTE.ballDark;
    pentagon(ball.x, ball.y, 4.6, rollAngle);
    context.fill();
    for (let i = 0; i < 5; i += 1) {
      const a = rollAngle + (i * Math.PI * 2) / 5;
      const px = ball.x + Math.cos(a) * (BALL_R - 1.5);
      const py = ball.y + Math.sin(a) * (BALL_R - 1.5);
      pentagon(px, py, 3.4, a + 0.6);
      context.fill();
    }
    // Seams from the centre pentagon to the patches.
    context.strokeStyle = 'rgba(31,41,55,0.5)';
    context.lineWidth = 1;
    for (let i = 0; i < 5; i += 1) {
      const a = rollAngle + (i * Math.PI * 2) / 5;
      context.beginPath();
      context.moveTo(ball.x + Math.cos(a) * 4.6, ball.y + Math.sin(a) * 4.6);
      context.lineTo(ball.x + Math.cos(a) * (BALL_R - 4), ball.y + Math.sin(a) * (BALL_R - 4));
      context.stroke();
    }
    // Glossy highlight, top-left where the floodlights are.
    context.fillStyle = 'rgba(255,255,255,0.75)';
    context.beginPath();
    context.ellipse(ball.x - 4.5, ball.y - 5, 3.4, 2.2, -0.6, 0, Math.PI * 2);
    context.fill();
  }

  // A top-down human footballer, not a dot: head with hair and skin, shirt with a
  // number, shorts, socks and shoes, drawn rotated to the way the player faces.
  // Skin and hair vary per shirt number so teammates are tellable apart at a glance.
  const SKINS = ['#f0c08a', '#e0ac69', '#c68642', '#8d5524', '#f6d5a0'];
  const HAIRS = ['#20242b', '#4a3226', '#111111', '#6b4423', '#2e2a26'];

  function drawPlayer(p, state) {
    const team = TEAMS[p.team];
    const gk = p.role === 'gk';
    // Keepers wear yellow so they read instantly; outfield shirts are the team colour.
    const shirt = gk ? '#facc15' : team.color;
    const shirtDark = gk ? '#a16207' : team.dark;
    const shorts = gk ? '#1f2937' : '#f8fafc';
    const socks = gk ? '#facc15' : team.color;
    const skin = SKINS[p.num % SKINS.length];
    const hair = HAIRS[(p.num * 2 + (p.team === 'blue' ? 1 : 0)) % HAIRS.length];
    const running = p.speed > 40;
    const sprinting = p.speed > 300;
    const kicking = p.kickAnim > 0;
    const kickProgress = kicking ? 1 - p.kickAnim / 0.28 : 0;
    const celebrating = state.phase === 'goal' && p.team === state.goalTeam;
    const disappointed = state.phase === 'goal' && p.team !== state.goalTeam;
    const idle = !running && !kicking && !celebrating;
    // Per-player gait: stride length and arm swing grow with speed, so a sprint reads
    // as a sprint — wide steps, hard arm pump — not just a faster walk.
    const speedF = Math.min(p.speed / PLAYER.sprintSpeed, 1);
    const breath = Math.sin(state.elapsed * 2.2 + (p.idlePhase || 0));
    const bob = running ? Math.sin(p.runPhase) * (1.5 + speedF * 1.5) : breath * 0.8;
    const jumpY = celebrating ? -Math.abs(Math.sin(state.goalTimer * 6)) * 18 : 0;
    const oy = p.y + bob * 0.4 + jumpY;
    const angle = Math.atan2(p.faceY, p.faceX) + Math.PI / 2;
    const shoe = '#1f2937';

    // Soft two-layer shadow on the grass (stays on the ground when the player jumps,
    // and shrinks a little with the jump so the leap reads as height).
    const shadowScale = celebrating ? 1 - Math.abs(jumpY) / 48 : 1;
    context.fillStyle = 'rgba(0,0,0,0.12)';
    context.beginPath();
    context.ellipse(p.x + 3, p.y + 14, 18 * shadowScale, 8.5 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(0,0,0,0.30)';
    context.beginPath();
    context.ellipse(p.x + 3, p.y + 14, 13.5 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();

    // Local space: facing is -Y (up), so the head leads and the feet trail behind.
    context.save();
    context.translate(p.x, oy);
    context.rotate(angle);
    // Idle players shift their weight foot to foot, like a player waiting for the ball.
    if (idle && state.phase === 'play') {
      context.translate(Math.sin(state.elapsed * 2.6 + p.num * 1.3) * 1.4, 0);
    }

    // Legs: socks from the hips down, dark shoes at the feet. Running feet alternate
    // forward and back along the facing axis — wider and harder at sprint pace; a kick
    // swings one foot right through; idle players take small ready steps in place.
    const legSwing = running ? Math.sin(p.runPhase) * (4 + speedF * 6) : 0;
    const kickSwing = kicking ? Math.sin(kickProgress * Math.PI) : 0;
    const stepSway = idle ? Math.sin(state.elapsed * 2.6 + p.num * 1.3) : 0;
    function leg(side, ankleY) {
      const hipX = side * 5;
      context.strokeStyle = socks;
      context.lineWidth = 5;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(hipX, 11);
      context.lineTo(hipX + side * 1.5, ankleY);
      context.stroke();
      context.fillStyle = shoe;
      context.beginPath();
      context.ellipse(hipX + side * 1.5, ankleY + 1.5, 4.6, 3.4, 0, 0, Math.PI * 2);
      context.fill();
    }
    if (celebrating) {
      // Legs tucked under the jump.
      leg(-1, 15);
      leg(1, 15);
    } else if (kicking) {
      leg(1, 17 - 18 * kickSwing);
      leg(-1, 17);
    } else if (running) {
      leg(-1, 17 + legSwing);
      leg(1, 17 - legSwing);
    } else {
      leg(-1, 17 + stepSway * 2);
      leg(1, 17 - stepSway * 2);
    }
    context.lineCap = 'butt';

    // Shorts.
    context.fillStyle = shorts;
    roundRect(-10, 5, 20, 8, 3);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.lineWidth = 1;
    context.stroke();

    // Lean and twist: sprinters hunch forward into the run, and the upper body
    // rotates through a kick — torso, arms and head move as one unit.
    const lean = (sprinting ? 4 : speedF * 2.5) + kickSwing * 2;
    const twist = kicking ? (kickProgress - 0.5) * 0.45 : 0;
    context.save();
    context.translate(0, -lean);
    context.rotate(twist);

    // Torso: the team shirt, with a white collar.
    context.fillStyle = shirt;
    roundRect(-11, -6, 22, 13, 6);
    context.fill();
    context.strokeStyle = shirtDark;
    context.lineWidth = 1.5;
    context.stroke();
    context.strokeStyle = 'rgba(255,255,255,0.7)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(0, -6, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    context.stroke();

    // Arms: shirt sleeves, then skin forearms. They pump hard against the legs while
    // running, stretch out on a kick, and rise high in a goal celebration.
    const armSwing = running ? Math.sin(p.runPhase) * (4 + speedF * 5) * (p.armAmp || 1) : 0;
    function arm(side) {
      const sx = side * 11;
      const sy = -3;
      let hx;
      let hy;
      if (celebrating) {
        // Arms thrown wide and waving.
        hx = side * 16;
        hy = -22 + Math.sin(state.elapsed * 9 + side * 1.6) * 3;
      } else if (kicking) {
        // Arms flung wide for balance.
        hx = side * 20;
        hy = -2;
      } else if (running) {
        hx = side * 14;
        hy = 3 + (side < 0 ? -armSwing : armSwing);
      } else if (disappointed) {
        // Beaten team: arms hang at the sides.
        hx = side * 13;
        hy = 9;
      } else {
        hx = side * 14;
        hy = 6 + breath * 0.6;
      }
      const mx = (sx + hx) / 2;
      const my = (sy + hy) / 2;
      context.strokeStyle = shirt;
      context.lineWidth = 5;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(sx, sy);
      context.lineTo(mx, my);
      context.stroke();
      context.strokeStyle = skin;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(mx, my);
      context.lineTo(hx, hy);
      context.stroke();
      context.lineCap = 'butt';
    }
    arm(-1);
    arm(1);

    // Head: skin, with hair covering everything but the face wedge at the front.
    // Idle players glance left and right, watching the game — the face wedge and the
    // eyes turn with the look, so the head reads as alive, not painted on.
    const look = idle ? Math.sin(state.elapsed * 0.9 + (p.idlePhase || 0)) * 0.55 : 0;
    context.fillStyle = skin;
    context.beginPath();
    context.arc(0, -11, 6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.22)';
    context.lineWidth = 1;
    context.stroke();
    context.strokeStyle = hair;
    context.lineWidth = 4.5;
    context.beginPath();
    context.arc(0, -11, 6, -Math.PI / 2 + 1.05 + look, -Math.PI / 2 + Math.PI * 2 - 1.05 + look);
    context.stroke();
    // Eyes: two dots in the face wedge, following the look.
    context.fillStyle = 'rgba(20,20,25,0.85)';
    for (const side of [-1, 1]) {
      const ea = -Math.PI / 2 + side * 0.34 + look;
      context.beginPath();
      context.arc(Math.cos(ea) * 3.8, -11 + Math.sin(ea) * 3.8, 1.1, 0, Math.PI * 2);
      context.fill();
    }

    context.restore(); // end of the leaned / twisted upper body
    context.restore(); // end of the figure transform

    // Shirt number, kept upright so it always reads.
    text(String(p.num), p.x, oy + 4.5, 12, shirtDark, 'center', 'bold');
    text(String(p.num), p.x, oy + 3.5, 12, PALETTE.white, 'center', 'bold');

    if (p.controlled) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(p.x, oy - 30);
      context.lineTo(p.x - 7, oy - 40);
      context.lineTo(p.x + 7, oy - 40);
      context.closePath();
      context.fill();
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(p.x, oy, 23, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      context.globalAlpha = Math.max(0, Math.min(1, pt.life));
      context.fillStyle = pt.color;
      context.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size * 0.7);
    }
    context.globalAlpha = 1;
  }

  // Cheering crowd: when a goal is scored, fans in both stands leap up and wave
  // their arms in a travelling wave, so the stadium erupts with the goal.
  const CHEER_FANS = (() => {
    const rnd = createRandom(20261210);
    const fans = [];
    const cheerSkins = ['#f0c08a', '#e0ac69', '#c68642', '#8d5524', '#f6d5a0'];
    const cheerShirts = ['#f2c94c', '#e63946', '#5b8cff', '#f8fafc', '#ff8c42', '#3cb54e', '#b565d8', '#f472b6', '#22d3ee'];
    for (const side of [0, 1]) {
      for (let y = 84; y < 648; y += 9) {
        if (rnd() < 0.3) continue;
        fans.push({
          x: side === 0 ? 14 + rnd() * 48 : FIELD.width - 14 - rnd() * 48,
          y: y + (rnd() - 0.5) * 4,
          skin: cheerSkins[(rnd() * cheerSkins.length) | 0],
          shirt: cheerShirts[(rnd() * cheerShirts.length) | 0],
          phase: rnd() * Math.PI * 2,
          flag: rnd() < 0.06,
        });
      }
    }
    return fans;
  })();

  function drawCheer(state) {
    const wave = state.goalTimer; // counts down from GOAL_PAUSE, so the wave travels as it falls
    for (const fan of CHEER_FANS) {
      const lift = Math.abs(Math.sin(wave * 7 + fan.phase));
      const armWave = Math.sin(wave * 9 + fan.phase) * 0.6;
      const hy = fan.y - lift * 4;
      // Body, slightly larger than the seated fans: the crowd is on its feet.
      context.fillStyle = fan.shirt;
      context.beginPath();
      context.arc(fan.x, hy + 3, 3.4, 0, Math.PI * 2);
      context.fill();
      // Head.
      context.fillStyle = fan.skin;
      context.beginPath();
      context.arc(fan.x, hy - 1, 2.5, 0, Math.PI * 2);
      context.fill();
      // Raised arms, waving.
      context.strokeStyle = fan.skin;
      context.lineWidth = 1.6;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(fan.x - 2.6, hy + 2);
      context.lineTo(fan.x - 5, hy - 4 - lift * 2 + armWave);
      context.moveTo(fan.x + 2.6, hy + 2);
      context.lineTo(fan.x + 5, hy - 4 - lift * 2 - armWave);
      context.stroke();
      context.lineCap = 'butt';
      if (fan.flag) {
        context.strokeStyle = '#e5e7eb';
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(fan.x + 4, hy + 2);
        context.lineTo(fan.x + 4, hy - 8 - lift * 2);
        context.stroke();
        context.fillStyle = fan.shirt;
        context.beginPath();
        context.moveTo(fan.x + 4, hy - 8 - lift * 2);
        context.lineTo(fan.x + 10, hy - 6 - lift * 2);
        context.lineTo(fan.x + 4, hy - 4 - lift * 2);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawHud(state, best) {
    // Scoreboard, top centre.
    const w = 400;
    const h = 74;
    const x = (FIELD.width - w) / 2;
    context.fillStyle = 'rgba(10,25,15,0.82)';
    roundRect(x, 10, w, h, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    const score = `${state.score.red} - ${state.score.blue}`;
    text('MERAH', x + 26, 38, 18, TEAMS.red.light, 'left', 'bold');
    text(scoreLabel(score), FIELD.width / 2, 42, 30, PALETTE.text, 'center', 'bold');
    text('BIRU', x + w - 26, 38, 18, TEAMS.blue.light, 'right', 'bold');
    text(clockText(state.clock), FIELD.width / 2, 70, 19, PALETTE.gold, 'center', 'bold');
    // Title, top left; best, top right.
    text('⚽ TEAM SOCCER', 24, 36, 22, PALETTE.text, 'left', 'bold');
    if (best > 0) text(bestLabel(best), FIELD.width - 24, 36, 17, PALETTE.muted, 'right');
    // Controls hint, bottom centre.
    text('WASD / panah: gerak   ·   Spasi: tendang   ·   X: umpan   ·   Shift: sprint   ·   P: jeda', FIELD.width / 2, FIELD.height - 14, 15, 'rgba(255,255,255,0.65)', 'center');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    const pulse = 1 + 0.07 * Math.sin(state.goalTimer * 10);
    context.fillStyle = 'rgba(10,25,15,0.55)';
    context.fillRect(0, FIELD.height / 2 - 100, FIELD.width, 200);
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2 - 10);
    context.scale(pulse, pulse);
    context.textBaseline = 'alphabetic';
    text('GOOOL!', 0, 0, 88, PALETTE.gold, 'center', 'bold');
    context.restore();
    text(`${team.name} mencetak gol!`, FIELD.width / 2, FIELD.height / 2 + 60, 28, team.light, 'center', 'bold');
    text('🎉', FIELD.width / 2, FIELD.height / 2 + 96, 24, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(18,41,26,0.94)';
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 50, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    'Laga 5 lawan 5 · 90 detik: bawa bola ke gawang Biru, cetak gol sebanyak-banyaknya.',
    'Pemain yang kamu kendalikan berganti otomatis ke yang terdekat dengan bola.',
    'Gerak: WASD / panah · Tendang: Spasi · Umpan: X · Sprint: Shift · Jeda: P',
    '',
  ];

  /** Paint one frame: the pitch, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    if (state.phase === 'goal') drawCheer(state);
    for (const p of state.players) drawPlayer(p, state);
    drawBall(state);
    drawParticles(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = best > 0 ? bestLabel(best) : 'Skor 0-0 di laga pertamamu? Buktikan!';
      drawPanel('⚽ TEAM SOCCER', TITLE_LINES, 'Tekan Spasi atau klik untuk mulai');
      return;
    }
    drawHud(state, best);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Jeda', ['Pertandingan menunggu kamu.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER) {
      const result = state.score.red > state.score.blue ? 'MENANG!' : state.score.red < state.score.blue ? 'KALAH' : 'SERI';
      const final = `${state.score.red} - ${state.score.blue}`;
      drawPanel(result, [`Merah ${final} Biru`, best > 0 ? bestLabel(best) : '', ''], 'Tekan Spasi atau klik untuk main lagi');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}

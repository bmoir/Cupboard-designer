/**
 * Cupboard Designer
 * Room: 4000 x 3000 mm
 * Usable wall: 2700 mm (door 820 mm on the left)
 * Ply: 16 mm thick, sheets 2400 x 1200 mm
 */

// ─── Constants ───────────────────────────────────────────────────────────────
const ROOM_W   = 4000;   // mm
const ROOM_H   = 3000;   // mm
const DOOR_W   = 820;    // mm
const WALL_W   = 2700;   // mm  (usable cupboard width, right of door)
const WALL_H   = 2400;   // mm  (standard cupboard/ceiling height)
const PLY_T    = 16;     // mm  ply thickness
const SHEET_W  = 2400;   // mm
const SHEET_H  = 1200;   // mm

// Canvas drawing scale
const SCALE    = 0.22;   // px per mm  (adjust for viewport)

// Derived px dimensions
let px = (mm) => mm * SCALE;

// ─── State ────────────────────────────────────────────────────────────────────
let shelves   = [];   // { id, y: mm from floor }
let dividers  = [];   // { id, x: mm from left of wall }
let doors     = [];   // { id, x, y, w, h } mm within wall
let sectionColours = {}; // key: "col_row" -> hex colour

let activeTool       = 'select';
let selectedElement  = null;   // { type, id }
let selectedSection  = null;   // { col, row }
let selectedColour   = '#ffffff';
let nextId = 1;

// Drag state
let dragging = false;
let dragStart = null;
let dragOrigin = null;

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const canvas     = document.getElementById('design-canvas');
const ctx        = canvas.getContext('2d');
const matSummary = document.getElementById('mat-summary');
const desSummary = document.getElementById('design-summary');

// ─── Init ─────────────────────────────────────────────────────────────────────
function init() {
  resizeCanvas();
  bindToolbar();
  bindCanvas();
  draw();
  updatePanels();
}

function resizeCanvas() {
  // Total drawing area: door gap + wall + some room surrounds
  const totalW = ROOM_W + 200;   // a bit of room shown
  const totalH = ROOM_H + 200;

  // Fit to available space
  const wrap = document.getElementById('canvas-wrap');
  const maxW  = wrap.clientWidth  - 40;
  const maxH  = wrap.clientHeight - 40;
  const scaleW = maxW  / (totalW);
  const scaleH = maxH  / (totalH);
  const autoScale = Math.min(scaleW, scaleH, 0.28);

  // Reassign module-level scale
  window._SCALE = autoScale;
  px = (mm) => mm * autoScale;

  canvas.width  = Math.round(totalW * autoScale);
  canvas.height = Math.round(totalH * autoScale);
}

// ─── Drawing ──────────────────────────────────────────────────────────────────
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const ox = px(100);  // origin x (left margin in canvas)
  const oy = px(100);  // origin y (top margin)

  drawRoom(ox, oy);
  drawWallSections(ox, oy);
  drawShelves(ox, oy);
  drawDividers(ox, oy);
  drawDoors(ox, oy);
  drawDimensions(ox, oy);
  drawSelectionHighlight(ox, oy);
}

function drawRoom(ox, oy) {
  // Floor
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Room outline
  ctx.strokeStyle = '#444';
  ctx.lineWidth = 2;
  ctx.strokeRect(ox, oy, px(ROOM_W), px(ROOM_H));

  // Room floor fill
  ctx.fillStyle = '#1e1e2e';
  ctx.fillRect(ox + 1, oy + 1, px(ROOM_W) - 2, px(ROOM_H) - 2);

  // Wall (top)
  ctx.fillStyle = '#2a2a3a';
  ctx.fillRect(ox, oy, px(ROOM_W), px(WALL_H));

  // Door opening on left
  // The door is at x=0 of room, width=820mm
  ctx.fillStyle = '#0d0d1a';
  ctx.fillRect(ox, oy, px(DOOR_W), px(WALL_H));

  // Door frame
  ctx.strokeStyle = '#555';
  ctx.lineWidth = 3;
  ctx.strokeRect(ox, oy, px(DOOR_W), px(WALL_H));

  // Door swing arc
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.arc(ox, oy, px(DOOR_W), 0, Math.PI / 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Door label
  ctx.fillStyle = '#555';
  ctx.font = `${px(60)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('DOOR', ox + px(DOOR_W / 2), oy + px(WALL_H / 2));
  ctx.fillText('820mm', ox + px(DOOR_W / 2), oy + px(WALL_H / 2) + px(80));

  // Cupboard back wall
  const wx = ox + px(DOOR_W);   // x start of usable wall
  ctx.fillStyle = '#252535';
  ctx.fillRect(wx, oy, px(WALL_W), px(WALL_H));

  // Cupboard outline
  ctx.strokeStyle = '#8888aa';
  ctx.lineWidth = 2;
  ctx.strokeRect(wx, oy, px(WALL_W), px(WALL_H));

  // Remaining wall right of cupboard (none — goes to right room wall)
  // Right room wall already drawn by room outline
}

function getSortedDividers() {
  return [0, ...dividers.map(d => d.x).sort((a, b) => a - b), WALL_W];
}

function getSortedShelves() {
  return [0, ...shelves.map(s => s.y).sort((a, b) => a - b), WALL_H];
}

function drawWallSections(ox, oy) {
  const wx = ox + px(DOOR_W);
  const xs = getSortedDividers();
  const ys = getSortedShelves();

  for (let ci = 0; ci < xs.length - 1; ci++) {
    for (let ri = 0; ri < ys.length - 1; ri++) {
      const key = `${ci}_${ri}`;
      const colour = sectionColours[key];
      if (colour) {
        const sx = wx + px(xs[ci]);
        const sy = oy + px(ys[ri]);
        const sw = px(xs[ci + 1] - xs[ci]);
        const sh = px(ys[ri + 1] - ys[ri]);

        // Draw coloured background with slight inset for the ply thickness
        const inset = px(PLY_T / 2);
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(sx + inset, sy + inset, sw - inset * 2, sh - inset * 2);
        ctx.globalAlpha = 1.0;
      }
    }
  }
}

function drawShelves(ox, oy) {
  const wx = ox + px(DOOR_W);

  shelves.forEach(shelf => {
    const sy = oy + px(shelf.y);
    const isSelected = selectedElement?.type === 'shelf' && selectedElement.id === shelf.id;

    // Shelf board (horizontal ply)
    ctx.fillStyle = isSelected ? '#f0c040' : '#c8a060';
    ctx.fillRect(wx, sy, px(WALL_W), px(PLY_T));

    // Edge highlight
    ctx.strokeStyle = isSelected ? '#ffe060' : '#e0b870';
    ctx.lineWidth = 1;
    ctx.strokeRect(wx, sy, px(WALL_W), px(PLY_T));

    // Dimension label
    ctx.fillStyle = isSelected ? '#ffe060' : '#e0c080';
    ctx.font = `${Math.max(9, px(55))}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`${shelf.y}mm`, wx + px(20), sy - px(10));
  });
}

function drawDividers(ox, oy) {
  const wx = ox + px(DOOR_W);

  dividers.forEach(div => {
    const dx = wx + px(div.x);
    const isSelected = selectedElement?.type === 'divider' && selectedElement.id === div.id;

    ctx.fillStyle = isSelected ? '#f0c040' : '#c8a060';
    ctx.fillRect(dx, oy, px(PLY_T), px(WALL_H));

    ctx.strokeStyle = isSelected ? '#ffe060' : '#e0b870';
    ctx.lineWidth = 1;
    ctx.strokeRect(dx, oy, px(PLY_T), px(WALL_H));

    // Label
    ctx.fillStyle = isSelected ? '#ffe060' : '#e0c080';
    ctx.font = `${Math.max(9, px(55))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(dx + px(PLY_T / 2), oy + px(WALL_H) + px(30));
    ctx.fillText(`${div.x}`, 0, 0);
    ctx.restore();
  });
}

function drawDoors(ox, oy) {
  const wx = ox + px(DOOR_W);

  doors.forEach(door => {
    const dx = wx + px(door.x);
    const dy = oy + px(door.y);
    const dw = px(door.w);
    const dh = px(door.h);
    const isSelected = selectedElement?.type === 'door' && selectedElement.id === door.id;

    // Door panel
    ctx.fillStyle = isSelected ? 'rgba(240,192,64,0.25)' : 'rgba(180,140,80,0.18)';
    ctx.fillRect(dx, dy, dw, dh);

    // Door border
    ctx.strokeStyle = isSelected ? '#ffe060' : '#c8a060';
    ctx.lineWidth = isSelected ? 2 : 1.5;
    ctx.strokeRect(dx, dy, dw, dh);

    // Handle
    const hx = door.handleSide === 'right' ? dx + dw - px(30) : dx + px(20);
    const hy = dy + dh / 2;
    ctx.fillStyle = isSelected ? '#ffe060' : '#888';
    ctx.beginPath();
    ctx.roundRect(hx, hy - px(30), px(16), px(60), px(8));
    ctx.fill();

    // Opening direction arc
    ctx.strokeStyle = isSelected ? 'rgba(255,224,96,0.4)' : 'rgba(200,160,96,0.3)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    if (door.handleSide === 'right') {
      ctx.arc(dx, dy + dh, dw, -Math.PI / 2, 0);
    } else {
      ctx.arc(dx + dw, dy + dh, dw, Math.PI, -Math.PI / 2);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Size label
    ctx.fillStyle = isSelected ? '#ffe060' : '#b0906040';
    ctx.font = `${Math.max(8, px(40))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(`${door.w}×${door.h}`, dx + dw / 2, dy + dh / 2);
  });
}

function drawDimensions(ox, oy) {
  const wx = ox + px(DOOR_W);
  ctx.strokeStyle = '#446688';
  ctx.fillStyle = '#6699bb';
  ctx.lineWidth = 1;
  ctx.font = `${Math.max(9, px(50))}px sans-serif`;
  ctx.textAlign = 'center';

  // Overall width dim above cupboard
  drawDim(wx, oy - px(60), wx + px(WALL_W), oy - px(60), `${WALL_W}mm`);

  // Overall height dim to right
  const rx = wx + px(WALL_W) + px(50);
  drawDimV(rx, oy, rx, oy + px(WALL_H), `${WALL_H}mm`);

  // Divider dims
  const xs = getSortedDividers();
  for (let i = 0; i < xs.length - 1; i++) {
    const segW = xs[i + 1] - xs[i];
    const mx   = wx + px(xs[i] + segW / 2);
    drawDim(wx + px(xs[i]), oy + px(WALL_H) + px(30),
            wx + px(xs[i + 1]), oy + px(WALL_H) + px(30),
            `${segW}`);
  }

  // Shelf dims
  const ys = getSortedShelves();
  for (let i = 0; i < ys.length - 1; i++) {
    const segH = ys[i + 1] - ys[i];
    drawDimV(wx - px(50), oy + px(ys[i]),
             wx - px(50), oy + px(ys[i + 1]),
             `${segH}`);
  }
}

function drawDim(x1, y1, x2, y2, label) {
  const tickH = px(8);
  ctx.beginPath();
  ctx.moveTo(x1, y1 - tickH); ctx.lineTo(x1, y1 + tickH);
  ctx.moveTo(x2, y2 - tickH); ctx.lineTo(x2, y2 + tickH);
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.fillText(label, (x1 + x2) / 2, y1 - px(12));
}

function drawDimV(x1, y1, x2, y2, label) {
  const tickW = px(8);
  ctx.beginPath();
  ctx.moveTo(x1 - tickW, y1); ctx.lineTo(x1 + tickW, y1);
  ctx.moveTo(x2 - tickW, y2); ctx.lineTo(x2 + tickW, y2);
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.save();
  ctx.translate(x1 + px(14), (y1 + y2) / 2);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawSelectionHighlight(ox, oy) {
  if (!selectedSection) return;
  const { col, row } = selectedSection;
  const xs = getSortedDividers();
  const ys = getSortedShelves();
  if (col >= xs.length - 1 || row >= ys.length - 1) return;

  const wx = ox + px(DOOR_W);
  const sx = wx + px(xs[col]);
  const sy = oy + px(ys[row]);
  const sw = px(xs[col + 1] - xs[col]);
  const sh = px(ys[row + 1] - ys[row]);

  ctx.strokeStyle = '#e94560';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(sx + 2, sy + 2, sw - 4, sh - 4);
  ctx.setLineDash([]);
}

// ─── Toolbar binding ──────────────────────────────────────────────────────────
function bindToolbar() {
  ['select','shelf','vbreak','door','delete'].forEach(t => {
    document.getElementById(`tool-${t}`).addEventListener('click', () => setTool(t));
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    if (confirm('Reset the entire design?')) {
      shelves = []; dividers = []; doors = []; sectionColours = {};
      selectedElement = null; selectedSection = null;
      draw(); updatePanels();
    }
  });

  document.getElementById('apply-colour').addEventListener('click', applyColour);
  document.getElementById('clear-colour').addEventListener('click', clearColour);

  document.getElementById('custom-colour').addEventListener('input', e => {
    selectedColour = e.target.value;
    document.querySelectorAll('.swatch').forEach(s => s.classList.remove('selected'));
  });

  document.querySelectorAll('.swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      selectedColour = swatch.dataset.colour;
      document.querySelectorAll('.swatch').forEach(s => s.classList.remove('selected'));
      swatch.classList.add('selected');
      document.getElementById('custom-colour').value = selectedColour;
    });
  });
}

function setTool(t) {
  activeTool = t;
  document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`tool-${t}`).classList.add('active');
  canvas.style.cursor = t === 'select' ? 'default' : 'crosshair';

  // If delete tool, delete selected immediately
  if (t === 'delete') {
    deleteSelected();
    setTool('select');
  }
}

function deleteSelected() {
  if (!selectedElement) return;
  const { type, id } = selectedElement;
  if (type === 'shelf')   shelves   = shelves.filter(s => s.id !== id);
  if (type === 'divider') dividers  = dividers.filter(d => d.id !== id);
  if (type === 'door')    doors     = doors.filter(d => d.id !== id);
  selectedElement = null;
  draw(); updatePanels();
}

// ─── Canvas interaction ───────────────────────────────────────────────────────
function bindCanvas() {
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseup',   onMouseUp);
  canvas.addEventListener('click',     onClick);
}

function canvasToMM(e) {
  const rect = canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const ox = px(100);
  const oy = px(100);
  const wx = ox + px(DOOR_W);

  const mmX = (cx - wx) / (window._SCALE || SCALE);  // relative to wall left
  const mmY = (cy - oy) / (window._SCALE || SCALE);  // relative to wall top
  return { mmX, mmY };
}

function hitTestElement(cx, cy) {
  const ox = px(100);
  const oy = px(100);
  const wx = ox + px(DOOR_W);
  const sc = window._SCALE || SCALE;

  // Test shelves (horizontal bands)
  for (const shelf of shelves) {
    const sy = oy + shelf.y * sc;
    if (cy >= sy - 6 && cy <= sy + PLY_T * sc + 6 &&
        cx >= wx && cx <= wx + WALL_W * sc) {
      return { type: 'shelf', id: shelf.id };
    }
  }

  // Test dividers (vertical bands)
  for (const div of dividers) {
    const dx = wx + div.x * sc;
    if (cx >= dx - 6 && cx <= dx + PLY_T * sc + 6 &&
        cy >= oy && cy <= oy + WALL_H * sc) {
      return { type: 'divider', id: div.id };
    }
  }

  // Test doors
  for (const door of doors) {
    const dx = wx + door.x * sc;
    const dy = oy + door.y * sc;
    if (cx >= dx && cx <= dx + door.w * sc &&
        cy >= dy && cy <= dy + door.h * sc) {
      return { type: 'door', id: door.id };
    }
  }

  return null;
}

function hitTestSection(cx, cy) {
  const ox = px(100);
  const oy = px(100);
  const wx = ox + px(DOOR_W);
  const sc = window._SCALE || SCALE;

  if (cx < wx || cx > wx + WALL_W * sc) return null;
  if (cy < oy || cy > oy + WALL_H * sc) return null;

  const mmX = (cx - wx) / sc;
  const mmY = (cy - oy) / sc;

  const xs = getSortedDividers();
  const ys = getSortedShelves();

  let col = -1, row = -1;
  for (let i = 0; i < xs.length - 1; i++) {
    if (mmX >= xs[i] && mmX < xs[i + 1]) { col = i; break; }
  }
  for (let i = 0; i < ys.length - 1; i++) {
    if (mmY >= ys[i] && mmY < ys[i + 1]) { row = i; break; }
  }

  if (col >= 0 && row >= 0) return { col, row };
  return null;
}

function onClick(e) {
  const rect = canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;

  if (activeTool === 'select') {
    // Check element hit first
    const hit = hitTestElement(cx, cy);
    if (hit) {
      selectedElement = hit;
      selectedSection = null;
      draw(); updatePanels();
      return;
    }

    // Then check section for colour
    const sec = hitTestSection(cx, cy);
    if (sec) {
      selectedSection = sec;
      selectedElement = null;
      draw(); updatePanels();
      return;
    }

    selectedElement = null;
    selectedSection = null;
    draw(); updatePanels();
    return;
  }

  // Placement tools
  const { mmX, mmY } = canvasToMM(e);

  if (activeTool === 'shelf') {
    const rawY = parseInt(document.getElementById('shelf-height').value, 10);
    // Snap to input value, or use click Y
    const y = (e.shiftKey) ? Math.round(mmY / 10) * 10 : rawY;
    if (y > 0 && y < WALL_H) {
      // Check for duplicates (within 16mm)
      const dup = shelves.find(s => Math.abs(s.y - y) < PLY_T + 1);
      if (!dup) {
        shelves.push({ id: nextId++, y });
        document.getElementById('shelf-height').value = y;
      }
    }
  }

  if (activeTool === 'vbreak') {
    const rawX = parseInt(document.getElementById('vbreak-pos').value, 10);
    const x = (e.shiftKey) ? Math.round(mmX / 10) * 10 : rawX;
    if (x > 0 && x < WALL_W) {
      const dup = dividers.find(d => Math.abs(d.x - x) < PLY_T + 1);
      if (!dup) {
        dividers.push({ id: nextId++, x });
        document.getElementById('vbreak-pos').value = x;
      }
    }
  }

  if (activeTool === 'door') {
    // Find the section under click and fill it with a door
    const sec = hitTestSection(cx, cy);
    if (sec) {
      const xs = getSortedDividers();
      const ys = getSortedShelves();
      const col = sec.col, row = sec.row;
      const x = xs[col] + PLY_T / 2;
      const y = ys[row] + PLY_T / 2;
      const w = xs[col + 1] - xs[col] - PLY_T;
      const h = ys[row + 1] - ys[row] - PLY_T / 2;
      // Default handle on right side
      doors.push({ id: nextId++, x, y, w, h, handleSide: 'right' });
    }
  }

  draw(); updatePanels();
}

function onMouseDown(e) {
  if (activeTool !== 'select') return;
  const rect = canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const hit = hitTestElement(cx, cy);
  if (hit) {
    dragging = true;
    dragStart = { cx, cy };
    selectedElement = hit;
    if (hit.type === 'shelf') {
      const s = shelves.find(s => s.id === hit.id);
      dragOrigin = { y: s.y };
    } else if (hit.type === 'divider') {
      const d = dividers.find(d => d.id === hit.id);
      dragOrigin = { x: d.x };
    } else if (hit.type === 'door') {
      const d = doors.find(d => d.id === hit.id);
      dragOrigin = { x: d.x, y: d.y };
    }
    draw();
  }
}

function onMouseMove(e) {
  if (!dragging || !selectedElement) return;
  const rect = canvas.getBoundingClientRect();
  const cx = e.clientX - rect.left;
  const cy = e.clientY - rect.top;
  const sc = window._SCALE || SCALE;
  const dx = (cx - dragStart.cx) / sc;
  const dy = (cy - dragStart.cy) / sc;

  if (selectedElement.type === 'shelf') {
    const s = shelves.find(s => s.id === selectedElement.id);
    if (s) {
      s.y = Math.round(Math.max(PLY_T, Math.min(WALL_H - PLY_T, dragOrigin.y + dy)) / 10) * 10;
      document.getElementById('shelf-height').value = s.y;
    }
  } else if (selectedElement.type === 'divider') {
    const d = dividers.find(d => d.id === selectedElement.id);
    if (d) {
      d.x = Math.round(Math.max(PLY_T, Math.min(WALL_W - PLY_T, dragOrigin.x + dx)) / 10) * 10;
      document.getElementById('vbreak-pos').value = d.x;
    }
  } else if (selectedElement.type === 'door') {
    const d = doors.find(d => d.id === selectedElement.id);
    if (d) {
      d.x = Math.max(0, Math.min(WALL_W - d.w, Math.round((dragOrigin.x + dx) / 10) * 10));
      d.y = Math.max(0, Math.min(WALL_H - d.h, Math.round((dragOrigin.y + dy) / 10) * 10));
    }
  }

  draw(); updatePanels();
}

function onMouseUp() {
  dragging = false;
  dragStart = null;
  dragOrigin = null;
}

// ─── Colour ───────────────────────────────────────────────────────────────────
function applyColour() {
  if (!selectedSection) {
    alert('Click a wall section first (use Select tool), then apply colour.');
    return;
  }
  const key = `${selectedSection.col}_${selectedSection.row}`;
  sectionColours[key] = selectedColour;
  draw(); updatePanels();
}

function clearColour() {
  if (!selectedSection) return;
  const key = `${selectedSection.col}_${selectedSection.row}`;
  delete sectionColours[key];
  draw(); updatePanels();
}

// ─── Material calculator ──────────────────────────────────────────────────────
/**
 * Calculate total ply needed:
 *  - Top panel (ceiling of cupboard): WALL_W × depth
 *  - Bottom panel (floor of cupboard): WALL_W × depth
 *  - Each full-height divider: height × depth
 *  - Each shelf (between dividers, per bay): width × depth
 *  - Back panel is NOT counted (assumed wall)
 *
 * We simplify: depth is standard 300mm (kitchen base) or 400mm
 * We'll use 350mm as default.
 */
const DEPTH = 350; // mm cupboard depth

function calcMaterials() {
  const xs = getSortedDividers();
  const ys = getSortedShelves();

  let pieces = [];

  // Top panel
  pieces.push({ label: 'Top panel', qty: 1, w: WALL_W, h: DEPTH });

  // Bottom panel
  pieces.push({ label: 'Bottom panel', qty: 1, w: WALL_W, h: DEPTH });

  // Left and right end panels (full height)
  pieces.push({ label: 'End panels', qty: 2, w: WALL_H, h: DEPTH });

  // Dividers (full height per divider)
  if (dividers.length > 0) {
    pieces.push({ label: 'Vertical dividers', qty: dividers.length, w: WALL_H, h: DEPTH });
  }

  // Shelves - per bay width
  shelves.forEach(shelf => {
    for (let ci = 0; ci < xs.length - 1; ci++) {
      const bayW = xs[ci + 1] - xs[ci] - PLY_T;
      pieces.push({ label: `Shelf (bay ${ci + 1})`, qty: 1, w: bayW, h: DEPTH });
    }
  });

  // Doors
  doors.forEach(door => {
    pieces.push({ label: 'Door panel', qty: 1, w: door.w, h: door.h });
  });

  // Calculate sheets needed using a simple area approach
  const totalArea = pieces.reduce((sum, p) => sum + p.qty * p.w * p.h, 0);
  const sheetArea = SHEET_W * SHEET_H;
  const sheetsRaw = totalArea / sheetArea;
  const sheetsNeeded = Math.ceil(sheetsRaw * 1.15); // 15% waste

  return { pieces, totalArea, sheetsRaw, sheetsNeeded };
}

// ─── Panels ───────────────────────────────────────────────────────────────────
function updatePanels() {
  const { pieces, totalArea, sheetsRaw, sheetsNeeded } = calcMaterials();

  // Materials
  let html = '';
  pieces.forEach(p => {
    html += `<div class="mat-item"><span>${p.qty}× ${p.label}</span><span>${p.w}×${p.h}</span></div>`;
  });
  html += `<div class="mat-item" style="margin-top:8px"><span>Total area</span><span>${(totalArea / 1e6).toFixed(3)} m²</span></div>`;
  html += `<div class="mat-item"><span>Sheets (raw)</span><span>${sheetsRaw.toFixed(2)}</span></div>`;
  html += `<div class="mat-item"><span><strong>Sheets needed (+15%)</strong></span><span>${sheetsNeeded}</span></div>`;
  html += `<div class="mat-item"><span>Sheet size</span><span>${SHEET_W}×${SHEET_H}mm</span></div>`;
  html += `<div class="mat-item"><span>Ply thickness</span><span>${PLY_T}mm</span></div>`;
  matSummary.innerHTML = html;

  // Design summary
  const xs = getSortedDividers();
  const ys = getSortedShelves();
  let dhtml = '';

  dhtml += `<div class="section-label">WALL</div>`;
  dhtml += `<div class="summary-row"><span>Usable width</span><span>${WALL_W}mm</span></div>`;
  dhtml += `<div class="summary-row"><span>Height</span><span>${WALL_H}mm</span></div>`;

  dhtml += `<div class="section-label">BAYS (${xs.length - 1})</div>`;
  for (let i = 0; i < xs.length - 1; i++) {
    dhtml += `<div class="summary-row"><span>Bay ${i + 1}</span><span>${xs[i + 1] - xs[i]}mm</span></div>`;
  }

  dhtml += `<div class="section-label">SHELVES (${shelves.length})</div>`;
  [...shelves].sort((a, b) => a.y - b.y).forEach(s => {
    dhtml += `<div class="summary-row"><span>Shelf</span><span>${s.y}mm high</span></div>`;
  });

  dhtml += `<div class="section-label">DOORS (${doors.length})</div>`;
  doors.forEach(d => {
    dhtml += `<div class="summary-row"><span>Door</span><span>${d.w}×${d.h}mm</span></div>`;
  });

  if (selectedSection) {
    const key = `${selectedSection.col}_${selectedSection.row}`;
    const colour = sectionColours[key] || 'none';
    dhtml += `<div class="section-label">SELECTED SECTION</div>`;
    dhtml += `<div class="summary-row"><span>Col ${selectedSection.col + 1}, Row ${selectedSection.row + 1}</span><span style="color:${colour !== 'none' ? colour : '#888'}">${colour}</span></div>`;
  }

  desSummary.innerHTML = dhtml;
}

// ─── Resize handler ───────────────────────────────────────────────────────────
window.addEventListener('resize', () => {
  resizeCanvas();
  draw();
});

// ─── Boot ─────────────────────────────────────────────────────────────────────
window.addEventListener('load', init);

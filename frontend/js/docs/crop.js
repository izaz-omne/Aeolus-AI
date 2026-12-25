/** Crop a team photo: drag it, zoom it. The square on screen is exactly the square on the slide. */
const SIDE = 800, VIEW = 340, MAX_ZOOM = 4;
const limit = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Where the photo stands: `zoom` 1 just fills the square; x and y are its left and top edge, in shares of the square. */
export function place({ w, h }, { zoom = 1, cx = 0.5, cy = 0.5 } = {}) {
  const z = limit(zoom, 1, MAX_ZOOM), width = z * Math.max(1, w / h), height = z * Math.max(1, h / w);
  return { zoom: z, width, height, x: limit(0.5 - cx * width, 1 - width, 0), y: limit(0.5 - cy * height, 1 - height, 0) };
}
/** The point of the photo that stands in the middle of the square. */
export const centre = p => ({ cx: (0.5 - p.x) / p.width, cy: (0.5 - p.y) / p.height });

/** Opens the window. Gives back a square JPEG, or null if the person closes it. `from`: a file or the address of a photo. */
export async function cropPhoto(from, name = '') {
  const blob = typeof from === 'string' ? await (await fetch(from)).blob() : from;
  let photo;
  try { photo = await createImageBitmap(blob); } catch { throw new Error('Use a JPG, PNG or WebP photo.'); }
  const size = { w: photo.width, h: photo.height };
  // Faces sit above the middle of a portrait photo.
  let at = place(size, { cy: size.h > size.w ? 0.36 : 0.5 });

  const box = document.createElement('dialog');
  box.className = 'crop'; box.setAttribute('aria-label', 'Crop the photo');
  box.innerHTML = `<h2>Drag the photo until the face fits</h2><canvas width="${SIDE}" height="${SIDE}" tabindex="0" role="img" aria-label="Photo. Drag it, or use the arrow keys. Plus and minus zoom."></canvas>
    <label>Zoom <input type="range" min="1" max="${MAX_ZOOM}" step="0.01" value="1"></label><p class="hint">This square is what the team slide shows.</p>
    <p class="row"><button type="button" class="b is-main" data-ok>Use this photo</button><button type="button" class="b" data-no>Cancel</button></p>`;
  document.body.append(box);
  const canvas = box.querySelector('canvas'), range = box.querySelector('input'), ctx = canvas.getContext('2d');
  const draw = () => {
    ctx.fillStyle = '#dfe6ea'; ctx.fillRect(0, 0, SIDE, SIDE); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(photo, at.x * SIDE, at.y * SIDE, at.width * SIDE, at.height * SIDE);
    range.value = at.zoom;
  };
  const move = (dx, dy) => { at = { ...at, x: limit(at.x + dx, 1 - at.width, 0), y: limit(at.y + dy, 1 - at.height, 0) }; draw(); };
  const zoom = z => { at = place(size, { zoom: z, ...centre(at) }); draw(); };

  const fingers = new Map();
  const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.classList.add('is-held'); };
  canvas.onpointermove = e => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const before = fingers.size === 2 ? gap() : 0, side = canvas.getBoundingClientRect().width || VIEW;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) zoom(at.zoom * gap() / before);
    move((e.clientX - was.x) / side / fingers.size, (e.clientY - was.y) / side / fingers.size);
  };
  canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); if (!fingers.size) canvas.classList.remove('is-held'); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(at.zoom * Math.exp(-e.deltaY / 600)); }, { passive: false });
  canvas.onkeydown = e => {
    const by = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (by) { e.preventDefault(); move(...by); } else if (['+', '='].includes(e.key)) zoom(at.zoom * 1.08); else if (e.key === '-') zoom(at.zoom / 1.08);
  };
  range.oninput = () => zoom(Number(range.value));
  if (name) box.querySelector('h2').textContent = `Drag the photo until ${name}'s face fits`;
  draw(); box.showModal(); canvas.focus();

  return new Promise(done => {
    let out = null;
    box.onclick = e => {
      if (e.target.closest('[data-no]')) box.close();
      if (e.target.closest('[data-ok]')) canvas.toBlob(b => { out = b; box.close(); }, 'image/jpeg', 0.92);
    };
    box.onclose = () => { box.remove(); photo.close(); done(out); };
  });
}

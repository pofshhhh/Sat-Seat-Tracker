// An open-air exam hall on a city square at dusk: one desk per test center.
// Lamp lit + empty chair = seats open. Dark desk + someone sitting = full.
import * as T from './vendor/three.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function part(geometry, color, x, y, z, rx = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.rotateX(rx).translate(x, y, z);
  const c = new T.Color(color);
  const n = g.attributes.position.count;
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
  return g;
}
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const rod = (r, h) => new T.CylinderGeometry(r, r, h, 6);

function deskGeometry() {
  const wood = 0xb98a5a, steel = 0x4c5561;
  const parts = [part(box(1.3, 0.06, 0.8), wood, 0, 0.78, 0), part(box(0.6, 0.05, 0.55), wood, 0, 0.47, -0.85), part(box(0.6, 0.4, 0.05), wood, 0, 0.88, -1.12)];
  for (const x of [-0.58, 0.58]) for (const z of [-0.33, 0.33]) parts.push(part(rod(0.03, 0.76), steel, x, 0.38, z));
  for (const x of [-0.25, 0.25]) parts.push(part(rod(0.025, 0.46), steel, x, 0.23, -0.63), part(rod(0.025, 1.0), steel, x, 0.5, -1.08));
  parts.push(part(rod(0.09, 0.03), steel, 0.48, 0.82, 0), part(rod(0.015, 0.45), steel, 0.48, 1.05, 0));
  parts.push(part(new T.ConeGeometry(0.17, 0.17, 12, 1, true), 0x2f6b5a, 0.48, 1.3, 0));
  return T.mergeGeometries(parts);
}

function personGeometry() {
  const coat = 0x56627a, skin = 0xb5886c, hair = 0x20222b;
  return T.mergeGeometries([
    part(new T.CapsuleGeometry(0.23, 0.42, 4, 10), coat, 0, 0.92, -0.72, 0.28),
    part(new T.SphereGeometry(0.16, 12, 10), skin, 0, 1.42, -0.52),
    part(new T.SphereGeometry(0.175, 12, 10), hair, 0, 1.47, -0.56),
    part(new T.CapsuleGeometry(0.065, 0.42, 3, 6), coat, -0.24, 0.92, -0.4, 1.15),
    part(new T.CapsuleGeometry(0.065, 0.42, 3, 6), coat, 0.24, 0.92, -0.4, 1.15),
  ]);
}

// ---------- the city. Same buildings every visit, so the "random" numbers come from a fixed seed.
function dice(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function tiled(size, paint) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size });
  paint(c.getContext('2d'));
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 16 x 16 windows per tile; `lit` paints only the ones with a light on.
const facade = (lit) => tiled(512, (g) => {
  const roll = dice(77);
  g.fillStyle = lit ? '#000' : '#fff';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const on = roll() < 0.34, tone = ['#ffd9a0', '#ffc67a', '#dfe8ff'][Math.floor(roll() * 3)];
    g.fillStyle = lit ? (on ? tone : '#000') : '#56627a';
    g.fillRect(x * 32 + 7, y * 32 + 7, 18, 17);
  }
});

function block(w, h, d, color, x, z, turn, roll) {
  const g = part(box(w, h, d), color, 0, h / 2 - 0.3, 0);
  const uv = g.attributes.uv, n = g.attributes.normal;
  const u0 = Math.floor(roll() * 16) / 16, v0 = Math.floor(roll() * 16) / 16;
  for (let i = 0; i < uv.count; i++) {
    const wide = Math.round(Math.abs(n.getX(i)) > 0.5 ? d : w), tall = Math.round(h);
    if (n.getY(i) > 0.5) uv.setXY(i, 0, 0); // plain roof
    else uv.setXY(i, u0 + (uv.getX(i) * wide) / 16, v0 + (uv.getY(i) * tall) / 16);
  }
  return g.rotateY(turn).translate(x, 0, z);
}

function cityGeometry() {
  const roll = dice(2027), out = [];
  const paint = [0x8d93a3, 0xa39a92, 0x7486a0, 0xb0a08e, 0x67768f];
  for (let ring = 0; ring < 4; ring++) {
    const n = 26 + ring * 7;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * (ring % 2) + roll() * 0.3) / n) * Math.PI * 2;
      const dist = 82 + ring * 19 + roll() * 6;
      const tower = roll() < 0.3;
      const w = tower ? 7 + roll() * 3 : 10 + roll() * 7;
      const h = (tower ? 17 + roll() * 13 : 6 + roll() * 7) + ring * 2;
      out.push(block(w, h, tower ? w : 7, paint[Math.floor(roll() * 5)], Math.sin(a) * dist, Math.cos(a) * dist, a, roll));
    }
  }
  return T.mergeGeometries(out);
}

// Ulaanbaatar only: a blue glass sail like the Blue Sky Tower, and a colonnade like the Government Palace.
function landmarks(windows) {
  const g = new T.Group();
  const sail = new T.Shape().moveTo(-6, 0).lineTo(7, 0).quadraticCurveTo(8.5, 24, -6, 37).lineTo(-6, 0);
  const glass = new T.Mesh(
    new T.ExtrudeGeometry(sail, { depth: 6, bevelEnabled: false, curveSegments: 20 }),
    windows.clone(),
  );
  glass.material.vertexColors = false;
  glass.material.color.set(0x3f8fd6);
  const uv = glass.geometry.attributes.uv; // extrude gives uv in world units
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 16, uv.getY(i) / 16);
  glass.scale.setScalar(0.76);
  glass.position.set(13, -0.3, -88);
  glass.rotation.y = -0.25;

  const stone = 0xd6d3cd, parts = [part(box(58, 7, 7), 0xb9b8b8, 0, 3.2, -4), part(box(60, 0.8, 9), stone, 0, 7, -3.4), part(box(16, 9.5, 9), stone, 0, 4.4, -4), part(box(62, 0.6, 12), stone, 0, 0, -2)];
  for (let x = -28; x <= 28; x += 2.8) if (Math.abs(x) > 8) parts.push(part(box(0.7, 6.6, 0.7), stone, x, 3.4, 0.6));
  for (let x = -6.6; x <= 6.7; x += 2.2) parts.push(part(box(0.8, 9, 0.8), stone, x, 4.3, 1.2));
  const palace = new T.Mesh(T.mergeGeometries(parts), new T.MeshLambertMaterial({ vertexColors: true }));
  const glow = new T.Mesh(
    T.mergeGeometries([new T.PlaneGeometry(56, 5).translate(0, 3.4, -0.4), new T.PlaneGeometry(14, 7.4).translate(0, 4.2, 0.6)]),
    new T.MeshBasicMaterial({ color: 0xc9995c }),
  );
  const hall = new T.Group().add(palace, glow);
  hall.position.set(-13, 0, -66);
  hall.rotation.y = 0.2;
  return g.add(glass, hall);
}

function plaza() {
  const map = tiled(256, (g) => {
    const roll = dice(5);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = `hsl(222 7% ${50 + roll() * 7}%)`;
      g.fillRect(x * 64, y * 64, 64, 64);
    }
    g.strokeStyle = '#5d6270';
    g.lineWidth = 2;
    for (let i = 0; i < 256; i += 64) g.strokeRect(i, -4, 64, 264), g.strokeRect(-4, i, 264, 64);
  });
  map.repeat.set(24, 24);
  return new T.Mesh(new T.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map }));
}

function glowTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.42)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(c);
}

function label(name, sub, lit, size, room) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const big = '600 60px Archivo, sans-serif', small = '500 40px Archivo, sans-serif';
  g.font = big;
  const w = g.measureText(name).width;
  g.font = small;
  c.width = Math.ceil(Math.max(w, g.measureText(sub).width) + 24);
  c.height = 128;
  g.textAlign = 'center';
  g.shadowColor = 'rgba(20,26,40,.9)';
  g.shadowBlur = 10;
  g.font = big;
  g.fillStyle = '#fff';
  g.fillText(name, c.width / 2, 58);
  g.font = small;
  g.fillStyle = lit ? '#ffd27a' : '#c3cad8';
  g.fillText(sub, c.width / 2, 110);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthTest: false, fog: false }));
  const h = Math.min(size, (room * c.height) / c.width); // never wider than its own block
  s.center.set(0.5, 0);
  s.scale.set((c.width / c.height) * h, h, 1);
  s.renderOrder = 5;
  return s;
}

const hill = (x, z) => {
  const rise = Math.min(1, Math.max(0, Math.hypot(x, z) - 170) / 110);
  return -0.3 + rise * (24 + 11 * Math.sin(x * 0.021 + 1) + 8 * Math.sin(z * 0.027 + x * 0.017) + 3 * Math.sin(x * 0.07 + z * 0.05));
};

// Streets near the square, mountains around the city.
function land() {
  const g = new T.PlaneGeometry(800, 800, 140, 140).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  const street = new T.Color(0x3b4150), slope = new T.Color(0x56635a), c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, hill(x, z));
    c.lerpColors(street, slope, Math.min(1, Math.max(0, Math.hypot(x, z) - 150) / 40)).toArray(col, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
}

function sky() {
  return new T.Mesh(
    new T.SphereGeometry(900, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){
          float y = d.y;
          vec3 c = mix(vec3(.86,.58,.40), vec3(.62,.45,.47), smoothstep(.0,.10,y));
          c = mix(c, vec3(.24,.31,.45), smoothstep(.08,.26,y));
          c = mix(c, vec3(.07,.11,.21), smoothstep(.22,.75,y));
          vec2 g = vec2(atan(d.z,d.x)*90., y*120.); vec2 i = floor(g);
          float s = step(.985, h(i)) * smoothstep(.32, .0, length(fract(g)-.5)) * smoothstep(.16,.4,y);
          gl_FragColor = vec4(c + s*.8, 1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
}

// Desks in a block per group, blocks laid out in rows, everything centred on 0,0.
function arrange(groups) {
  const DX = 2.3, DZ = 2.7, GAP = 2.6;
  const blocks = groups.map((g) => {
    const cols = Math.ceil(Math.sqrt(g.centers.length * 1.7));
    const w = Math.max(cols * DX, g.name.length * 0.62); // room for the label
    return { ...g, cols, w, d: Math.ceil(g.centers.length / cols) * DZ };
  });
  const target = Math.max(...blocks.map((b) => b.w), Math.sqrt(blocks.reduce((s, b) => s + (b.w + GAP) * (b.d + GAP), 0) * 1.7));
  const rows = [];
  for (const b of blocks) {
    let row = rows.at(-1);
    if (!row || row.w + b.w > target) rows.push((row = { w: 0, d: 0, blocks: [] }));
    row.blocks.push(b);
    row.w += b.w + GAP;
    row.d = Math.max(row.d, b.d);
  }
  const depth = rows.reduce((s, r) => s + r.d + GAP, 0) - GAP;
  const width = Math.max(...rows.map((r) => r.w)) - GAP;
  const desks = [], labels = [];
  let z = depth / 2; // biggest group nearest the camera
  for (const r of rows) {
    let x = -(r.w - GAP) / 2;
    for (const b of r.blocks) {
      const inset = (b.w - Math.min(b.cols, b.centers.length) * DX) / 2;
      b.centers.forEach((c, i) => desks.push({ c, x: x + inset + ((i % b.cols) + 0.5) * DX, z: z - (Math.floor(i / b.cols) + 0.5) * DZ }));
      labels.push({ b, x: x + b.w / 2, z: z - b.d });
      x += b.w + GAP;
    }
    z -= r.d + GAP;
  }
  return { desks, labels, width, depth };
}

export function createScene(canvas, { onPick, onHover }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x77697a, 0.005);
  const camera = new T.PerspectiveCamera(34, 1, 0.5, 2500);
  const controls = new T.OrbitControls(camera, canvas);
  controls.enableDamping = !still;
  controls.maxPolarAngle = 1.48;
  controls.minDistance = 5;
  controls.enablePan = false;

  scene.add(new T.HemisphereLight(0x9db4e0, 0x4a4a38, 1.9));
  const sun = new T.DirectionalLight(0xffb27d, 2.1); // last light, low behind the desks
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.002;
  scene.add(sun, sun.target);

  const world = new T.Group(); // sky and city, scaled up when a country needs a bigger square
  const square = plaza();
  square.receiveShadow = true;
  const windows = new T.MeshLambertMaterial({ vertexColors: true, map: facade(false), emissiveMap: facade(true), emissive: 0xffffff });
  const ulaanbaatar = landmarks(windows);
  world.add(sky(), land(), square, new T.Mesh(cityGeometry(), windows), ulaanbaatar);
  scene.add(world);

  const glow = glowTexture();
  const lambert = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  const light = (color, opacity) => new T.MeshBasicMaterial({ map: glow, color, opacity, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const shapes = {
    desk: [deskGeometry(), lambert],
    person: [personGeometry(), lambert],
    paper: [new T.PlaneGeometry(0.42, 0.56).rotateX(-Math.PI / 2).translate(-0.05, 0.815, 0), new T.MeshBasicMaterial({ color: 0xfff1cf })],
    bulb: [new T.SphereGeometry(0.09, 10, 8).translate(0.48, 1.22, 0), new T.MeshBasicMaterial({ color: 0xffe2a0, fog: false })],
    onDesk: [new T.PlaneGeometry(1.3, 0.8).rotateX(-Math.PI / 2).translate(0, 0.825, 0), light(0xffb54a, 0.75)],
    onGround: [new T.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2).translate(0.2, 0.03, 0), light(0xff9d38, 0.5)],
    hit: [box(1.7, 1.7, 2).translate(0, 0.85, -0.3), new T.MeshBasicMaterial({ visible: false })],
  };
  const haloMat = new T.PointsMaterial({ map: glow, color: 0xffbd5e, size: 2.3, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const ring = new T.Mesh(new T.RingGeometry(1.25, 1.4, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, fog: false }));
  ring.visible = false;
  scene.add(ring);

  let field = null, desks = [], hit = null, lit = [], litCount = 0;
  let flight = null, frame = 0, last = 0;

  const wake = () => { frame ||= requestAnimationFrame(draw); };
  function draw(now) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    let busy = false;
    if (flight) {
      flight.t = still ? 1 : Math.min(1, flight.t + dt / flight.secs);
      const e = 1 - (1 - flight.t) ** 3;
      camera.position.lerpVectors(flight.from, flight.to, e);
      controls.target.lerpVectors(flight.look0, flight.look1, e);
      if (flight.t === 1) flight = null;
      busy = true;
    }
    if (lit.length && litCount < lit.max) { // lamps come on one after another
      litCount = still ? lit.max : Math.min(lit.max, litCount + dt * Math.max(8, lit.max / 1.4));
      for (const m of lit) m.isPoints ? m.geometry.setDrawRange(0, Math.floor(litCount)) : (m.count = Math.floor(litCount));
      busy = true;
    }
    if (controls.update()) busy = true;
    renderer.render(scene, camera);
    if (busy) wake();
  }
  controls.addEventListener('change', wake);
  controls.addEventListener('start', () => { flight = null; });

  function fly(to, look, secs, from = camera.position) {
    flight = { t: 0, secs, from: from.clone(), to, look0: controls.target.clone(), look1: look };
    wake();
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }

  let home = null;
  function frameField(size) {
    const probe = camera.clone();
    const look = new T.Vector3(0, 0.8, 0);
    const dir = new T.Vector3(0.2, size.labels.length > 8 ? 0.42 : 0.13, 1).normalize();
    const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [0, 3].map((y) => new T.Vector3((x * size.width) / 2, y, (z * size.depth) / 2))));
    let d = 9;
    do {
      d *= 1.04;
      look.y = d * 0.1; // aim above the desks so the skyline shows
      probe.position.copy(look).addScaledVector(dir, d);
      probe.lookAt(look);
      probe.updateMatrixWorld();
    } while (d < 900 && corners.some((c) => { const p = c.clone().project(probe); return Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.8; }));
    controls.maxDistance = d * 1.6;
    return { pos: probe.position.clone(), look };
  }

  function show(groups, { country, keepView }) {
    if (field) {
      scene.remove(field);
      field.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.isPoints) o.geometry.dispose();
        if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }
      });
    }
    field = new T.Group();
    scene.add(field);
    ring.visible = false;
    ulaanbaatar.visible = country === 'MN';
    desks = [];
    lit = [];
    hit = null;
    if (groups.length) {
      const plan = arrange(groups);
      desks = plan.desks;
      const at = new T.Matrix4();
      const place = (name, list) => {
        const m = new T.InstancedMesh(...shapes[name], Math.max(1, list.length));
        m.count = list.length;
        list.forEach((d, i) => m.setMatrixAt(i, at.makeTranslation(d.x, 0, d.z)));
        m.frustumCulled = false;
        field.add(m);
        return m;
      };
      const open = desks.filter((d) => d.c.seatAvailability).sort((a, b) => b.z - a.z || a.x - b.x);
      place('desk', desks).castShadow = true;
      place('person', desks.filter((d) => !d.c.seatAvailability)).castShadow = true;
      hit = place('hit', desks);
      hit.computeBoundingSphere();
      const halo = new T.Points(new T.BufferGeometry(), haloMat);
      halo.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(open.flatMap((d) => [d.x + 0.48, 1.22, d.z])), 3));
      halo.frustumCulled = false;
      field.add(halo);
      lit = [...['paper', 'bulb', 'onDesk', 'onGround'].map((n) => place(n, open)), halo];
      lit.max = open.length;
      litCount = keepView ? Math.max(0, open.length - 0.01) : 0;
      for (const m of lit) m.isPoints ? m.geometry.setDrawRange(0, 0) : (m.count = 0);
      home = frameField(plan);
      const dist = home.pos.length();
      world.scale.setScalar(Math.max(1, dist / 42)); // buildings start beyond the furthest zoom-out
      scene.fog.density = 0.2 / dist;
      for (const l of plan.labels) {
        const n = l.b.centers.filter((c) => c.seatAvailability).length;
        const s = label(l.b.name, `${n} of ${l.b.centers.length} open`, n > 0, Math.max(1.2, dist * 0.034), l.b.w + 2);
        s.position.set(l.x, 2, l.z);
        field.add(s);
      }
      const reach = Math.max(plan.width, plan.depth, 30);
      sun.position.set(-reach * 0.5, reach * 0.42, -reach * 0.8);
      Object.assign(sun.shadow.camera, { left: -reach * 0.75, right: reach * 0.75, top: reach * 0.75, bottom: -reach * 0.75, near: 0.1, far: reach * 3 });
      sun.shadow.camera.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
      if (!keepView) fly(home.pos, home.look, 1.6, home.pos.clone().multiplyScalar(1.3));
    }
    wake();
  }

  function mark(code) {
    const d = desks.find((x) => x.c.code === code);
    ring.visible = !!d;
    if (d) ring.position.set(d.x, 0.05, d.z - 0.25);
    wake();
    return d;
  }
  function focus(code) {
    const d = mark(code);
    if (!d) return;
    const look = new T.Vector3(d.x, 0.9, d.z);
    fly(look.clone().add(new T.Vector3(2.4, 2.9, 8.5)), look, 0.9);
  }

  const ray = new T.Raycaster(), mouse = new T.Vector2();
  function under(e) {
    if (!hit) return null;
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(mouse, camera);
    const h = ray.intersectObject(hit)[0];
    return h ? desks[h.instanceId].c : null;
  }
  let down = null;
  canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; // a drag, not a click
    const c = under(e);
    if (c) onPick(c);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.buttons || e.pointerType === 'touch') return onHover(null, e);
    onHover(under(e), e);
  });
  canvas.addEventListener('pointerleave', (e) => onHover(null, e));

  new ResizeObserver(resize).observe(canvas);
  resize();
  return { show, mark, focus, overview: () => { mark(null); if (home) fly(home.pos.clone(), home.look.clone(), 0.9); } };
}

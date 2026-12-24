import * as THREE from "./vendor/three.module.min.js";
import { Tree, tierRadius, UNIT_M } from "./tree.js";
import { COLORS, paintSkin } from "./art.js";
import { GLASS, SW, glassMaterial, ornamentShapes } from "./glass.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = Math.min(innerWidth, innerHeight) < 600;
const CELL = 186, PER_ROW = phone ? 16 : 22, ATLAS = CELL * PER_ROW, CELLS = PER_ROW * PER_ROW;
const MAX = 40000; // instances drawn when far away; beyond this we draw every 2nd, 3rd...
const FOV = 34, TAN = Math.tan((FOV * Math.PI) / 360);
const LIGHT = new THREE.Vector3(-0.55, 0.62, 0.56).normalize();
const HORIZON = "#ffffff";
const SPRIGS = phone ? 6500 : 15000, FINE = phone ? 1200 : 3000;
const OUT = 0.36; // how far ornaments stand off the boughs
const TOP = 1; // nothing hangs higher than this, so the star stays clear
const rnd = Math.random;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const col = (h) => new THREE.Color(h);

/** A fir sprig drawn needle by needle. Red channel = brightness, alpha = shape. Grows from the top edge down. */
function sprig() {
  const c = document.createElement("canvas"); c.width = c.height = 1024;
  const x = c.getContext("2d"); x.scale(2, 2); let a = 5; const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647;
  x.lineCap = "round";
  const twig = (x0, y0, ang, len) => {
    const X = (t) => x0 + Math.sin(ang) * len * t, Y = (t) => y0 + Math.cos(ang) * len * t;
    x.strokeStyle = "rgb(60,60,60)"; x.lineWidth = 6; x.beginPath(); x.moveTo(X(0), Y(0)); x.lineTo(X(1), Y(1)); x.stroke();
    for (let t = 0.03; t <= 1; t += 5 / len) for (const s of [-1, 1]) {
      const b = ang + s * (1.05 - 0.55 * t) + (rnd() - 0.5) * 0.4, n = (40 - 17 * t) * (0.75 + rnd() * 0.45), v = Math.round(75 + 90 * t + rnd() * 90), px = X(t) + Math.sin(b) * n, py = Y(t) + Math.cos(b) * n;
      x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = 3.6; x.beginPath(); x.moveTo(X(t), Y(t)); x.quadraticCurveTo(X(t) + Math.sin(b + s * 0.25) * n * 0.55, Y(t) + Math.cos(b + s * 0.25) * n * 0.55, px, py); x.stroke();
    }
  };
  for (const [t, l] of [[0.1, 205], [0.36, 175], [0.6, 115]]) for (const s of [-1, 1]) twig(256, 16 + 430 * (t + s * 0.035), s * 0.66, l);
  twig(256, 8, 0, 440);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

/** Two crossed cards, so a sprig has body from every side. */
function sprigCards() {
  const g = new THREE.InstancedBufferGeometry(), a = new THREE.PlaneGeometry(1, 1, 1, 4).translate(0, -0.5, 0), b = a.clone().rotateY(Math.PI / 2), n = a.attributes.position.count;
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([...a.attributes.uv.array, ...a.attributes.uv.array], 2));
  g.setIndex([...a.index.array, ...[...a.index.array].map((i) => i + n)]); return g;
}
/** A fallen sprig: a curled spray with needles standing up along the middle, so it has height from any angle. */
function looseLeaf() {
  const a = new THREE.PlaneGeometry(1, 1, 4, 8), b = new THREE.PlaneGeometry(0.62, 1, 1, 8).rotateY(Math.PI / 2), g = new THREE.BufferGeometry(), n = a.attributes.position.count;
  for (const q of [a, b]) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = q === a ? p.getX(i) : 0; p.setZ(i, p.getZ(i) + 0.5 * p.getY(i) ** 2 + 0.55 * x * x - 0.06); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([...a.attributes.uv.array, ...b.attributes.uv.array], 2));
  g.setIndex([...a.index.array, ...[...b.index.array].map((i) => i + n)]); g.computeVertexNormals(); return g;
}
/** One soft pad of snow: a finely divided sheet that the shader puffs up and drapes over a bough. */
function snowPad() { const g = new THREE.InstancedBufferGeometry(), a = new THREE.PlaneGeometry(2, 2, 9, 9); g.setAttribute("position", a.attributes.position); g.setIndex(a.index); return g; }
const SNOWY = 0.32; // how much of the tree the snow may ever cover
const PADS = Math.ceil(SPRIGS / 5);
const FORM = 2.1, LEAF = 1.05, OPEN = 1.7; // seconds: sparkles travel down, leaves start, leaves reach the ground
const GROW = 1.15; // seconds: sparkles run around the new part each time the tree grows

export class Scene {
  tree = new Tree();
  time = 0; swing = 0; swingV = 0; spin = 0; lift = 0; touched = false;
  cam = { a: 0.35, y: 3, d: 14 };
  data = new Map();    // id -> ornament from the server
  slotOf = new Map();  // id -> atlas cell
  cells = new Array(CELLS).fill(0);
  starA = 0; bornAt = new Map(); rungAt = new Map(); hid = [];
  moved = new Set(); held = null; visAt = new Map(); leaving = new Map(); shown = null; where = new Map(); frameNo = 0; ray = new THREE.Vector3(); punch = 0; punchV = 0;
  near = [];           // ids close enough to show their drawing
  queue = [];

  constructor(canvas, hooks) {
    this.hooks = hooks;
    // An opaque canvas: otherwise the soft edges of the needles let the white page shine through as specks.
    const context = canvas.getContext("webgl2", { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: "high-performance" });
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, context: context || undefined, antialias: true, powerPreference: "high-performance" }));
    r.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.75 : 2));
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(HORIZON, 100, 400);
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 5000);
    this.world(); this.ornaments(); this.input(canvas);
    addEventListener("resize", () => this.resize());
    this.resize();
    let last = performance.now();
    r.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; this.frame(dt); });
  }

  world() {
    const s = this.scene;
    this.renderer.setClearColor("#ffffff", 1);
    // The dark heart of the tree, so gaps between sprigs look deep rather than see-through.
    this.core = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: "#061510" }));
    this.trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 1, 28).translate(0, -0.5, 0), new THREE.ShaderMaterial({
      vertexShader: "varying vec2 v; varying vec3 n; void main(){ v = uv; n = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `varying vec2 v; varying vec3 n; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float b = ns(vec2(v.x*34.+ns(v*vec2(9.,7.))*2.5, v.y*7.))*.65 + ns(v*vec2(80.,30.))*.35; float l = .5+.6*max(0.,dot(normalize(n),normalize(vec3(-.5,.3,.7)))); gl_FragColor = vec4(mix(vec3(.17,.10,.07), vec3(.50,.35,.25), smoothstep(.25,.8,b))*l*mix(1.,.45,smoothstep(.55,1.,v.y)), 1.); }` }));
    s.add(this.core, this.trunk);
    const fg = sprigCards();
    this.leaf = {};
    for (const [k, n] of [["place", 4], ["look", 4], ["grew", 2]]) { this.leaf[k] = new THREE.InstancedBufferAttribute(new Float32Array(SPRIGS * n), n); fg.setAttribute(k, this.leaf[k]); }
    this.fir = new THREE.Mesh(fg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true,
      uniforms: { intro: { value: -1 }, late: { value: 0 }, gust: { value: new THREE.Vector4(0, 0, 0, 1) }, push: { value: new THREE.Vector3() }, map: { value: (this.sprigMap = sprig()) }, time: { value: 0 }, swing: { value: 0 }, fogColor: { value: new THREE.Vector3(1, 1, 1) }, fogNear: { value: 1 }, fogFar: { value: 1 }, sun: { value: LIGHT }, snow: { value: 0 } },
      // place = angle, y, radius, length. look = yaw, droop, shade, new growth.
      // Each sprig is a damped spring: it shoots out, overshoots, flaps and settles. Wind, spinning and your pointer bend it again.
      // grew = when it sprouted, when it was last stirred by the tree growing.
      vertexShader: `attribute vec4 place, look; attribute vec2 grew; uniform float time, swing, intro, late; uniform vec4 gust; uniform vec3 sun, push; varying vec2 v; uniform float snow; varying float lit, tip, fresh, f, pile, cover;
        void main(){ float h = fract(sin(place.x*37.7+place.y*91.3)*4375.5), age = intro < 0. ? 99. : min(time-late-place.y*intro-h*.32, grew.x == 0. ? 99. : time-grew.x), g = 1., flap = 0., st = time-grew.y;
          if (age < 5.) { age = max(age,0.); g = 1.-exp(-5.2*age)*cos(8.5*age); flap = exp(-1.7*age)*sin(8.5*age+.4)*smoothstep(0.,.1,age); }
          if (grew.y > 0. && st > 0. && st < 4.) flap += .32*exp(-1.9*st)*sin(9.*st)*smoothstep(0.,.1,st);
          float L = place.w*g, t = -position.y;
          vec3 o = vec3(sin(place.x),0.,cos(place.x)), r = vec3(cos(place.x),0.,-sin(place.x));
          float yaw = look.x + swing*.09*t + sin(time*.9+place.x*5.+place.y)*.03*t + flap*(h-.5)*1.3*t, dr = look.y - .3*t + flap*.75*t + sin(time*.55+place.x*2.-place.y*.4)*.03*t;
          vec3 d = o*sin(dr) - vec3(0.,cos(dr),0.), side = r*cos(yaw) + d*sin(yaw); d = d*cos(yaw) - r*sin(yaw); vec3 up = cross(d, side);
          float sink = L > 2.2 ? smoothstep(6.,2.5,distance(cameraPosition, o*place.z-vec3(0.,place.y,0.))/L)*L*.55 : 0.;
          vec3 w = o*max(0.,place.z-sink) + vec3(0.,-place.y,0.) + (d*t + side*position.x*.92 + up*position.z*.75)*L;
          vec3 near = w-gust.xyz; w += push*t*t*exp(-dot(near,near)/(gust.w*gust.w));
          vec3 n = normalize(o + vec3(0.,.5,0.) + side*position.x*.9 + up*.25);
          lit = (.55 + .62*max(0.,dot(n,sun)*.65+.35)) * look.z; tip = t; fresh = look.w; pile = .55+.45*n.y+.35*(h-.5); { float s = fract(h*57.3+place.w*9.1)*.8; cover = smoothstep(s, s+.2, snow); } // each sprig catches its snow at its own moment
          vec4 q = modelViewMatrix*vec4(w,1.); f = -q.z; v = uv; gl_Position = projectionMatrix*q; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec2 v; varying float lit, tip, fresh, f, pile, cover;
        void main(){ vec4 m = texture2D(map, v, -.5); float edge = clamp((m.a-.36)/max(fwidth(m.a),.02)+.5, 0., 1.); if (edge < .05) discard; // crisp needles at any distance
          float b = m.r*(.35+.85*tip);
          vec3 c = mix(vec3(.025,.105,.07), mix(vec3(.22,.50,.29), vec3(.46,.66,.33), fresh*tip), b)*lit*(1.12+.5*smoothstep(8.,60.,f)); // needles blend into shade from afar, so lift them there
          if (cover > 0.) c = mix(c, vec3(.97,.985,1.)*min(1.04,.74+.34*lit), smoothstep(1.55-.28*cover, 1.61-.28*cover, tip*.75+pile*.45+m.r*.42)*min(1.,cover*2.)); // snow settles on the outer tips first
          gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear,fogFar,f)), edge); }` }));
    this.fir.frustumCulled = false;
    const tg = sprigCards();
    for (const k of ["place", "look"]) tg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(FINE * 4), 4));
    this.twigs = new THREE.Mesh(tg, this.fir.material); this.twigs.frustumCulled = false; this.twigs.visible = false;
    // Every ornament hangs from its own twig, so none of them floats beside the tree.
    const hg = sprigCards(); for (const k of ["place", "look"]) hg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(CELLS * 12), 4)); hg.setAttribute("grew", new THREE.InstancedBufferAttribute(new Float32Array(CELLS * 6), 2));
    this.hooksMesh = new THREE.Mesh(hg, this.fir.material); this.hooksMesh.frustumCulled = false; hg.instanceCount = 0;
    s.add(this.fir, this.twigs, this.hooksMesh);

    // A polished gold star: ridged facets with softly curved reflections of a white studio.
    const P = [], B = [], q = (j) => { const a = (j * Math.PI) / 5, r = j % 2 ? 0.44 : 1; return [Math.sin(a) * r, Math.cos(a) * r, 0]; };
    for (let i = 0; i < 10; i++) { P.push(...q(i + 1), ...q(i), 0, 0, 0.32, ...q(i), ...q(i + 1), 0, 0, -0.32); B.push(1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 1); }
    const starG = new THREE.BufferGeometry(), stem = new THREE.CylinderGeometry(0.05, 0.13, 0.55, 24, 1, true).translate(0, -0.72, -0.02).toNonIndexed(); stem.setAttribute("bary", new THREE.Float32BufferAttribute(new Float32Array(stem.attributes.position.count * 3).fill(0.4), 3));
    starG.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); starG.setAttribute("bary", new THREE.Float32BufferAttribute(B, 3));
    const gold = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
      vertexShader: "attribute vec3 bary; varying vec3 b, w, l, o; void main(){ b = bary; o = position; vec4 q = modelMatrix*vec4(position,1.); w = q.xyz; l = mat3(modelMatrix)*vec3(position.xy, position.z*2.2+sign(position.z)*.25); gl_Position = projectionMatrix*viewMatrix*q; }",
      // Old red enamel over brass: chipped in patches, rubbed bare along the ridges.
      fragmentShader: `varying vec3 b, w, l, o; float h(vec3 p){ return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453); }
        float ns(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 V = normalize(cameraPosition-w), n = normalize(cross(dFdx(w),dFdy(w))); if (dot(n,V) < 0.) n = -n; n = normalize(mix(n, normalize(l+V*.25), .14));
          vec3 p = o + vec3(0.,0.,o.z > 0. ? 3. : 9.); float big = ns(p*4.2), mid = ns(p*11.), fine = ns(p*34.), grain = ns(p*vec3(70.,22.,40.));
          float e = min(b.x,min(b.y,b.z)), chip = smoothstep(.60,.64, big*.55+mid*.33+fine*.12), rub = smoothstep(.030,.012, e+(mid-.5)*.03), stem = step(o.y,-.42)*step(length(o.xz),.17)*step(.39,e); float bare = max(max(chip,rub*.9), stem);
          vec3 R = reflect(-V,n), sun = normalize(V*.75+vec3(0.,.62,0.)-normalize(cross(vec3(0.,1.,0.),V))*.5); float d = .52+.66*max(0.,dot(n,sun)), gloss = pow(max(0.,dot(R,sun)),14.);
          vec3 red = mix(vec3(.66,.09,.055), vec3(.90,.19,.11), .35+.65*mid)*(.86+.2*grain), brass = mix(vec3(.60,.42,.20), vec3(.90,.76,.50), fine);
          vec3 c = mix(red, brass, bare)*d; c *= 1.-.35*smoothstep(.0,.5,chip)*(1.-chip)*2.; c += vec3(1.,.82,.70)*gloss*mix(.28,.40,bare);
          gl_FragColor = vec4(c,1.); }` });
    this.star = new THREE.Group(); this.star.add(new THREE.Mesh(starG, gold), new THREE.Mesh(stem, gold)); s.add(this.star);

    // Everything standing on the ground moves down together as the tree gets taller.
    this.land = new THREE.Group(); s.add(this.land);
    // Plain white floor with the tree's soft shadow. Unit: tree radius.
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { R: { value: 5 }, on: { value: 1 }, page: { value: (this.page = new THREE.Vector3(1, 1, 1)) } },
      vertexShader: "varying vec3 w; void main(){ w = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }",
      fragmentShader: `varying vec3 w; uniform float R, on; uniform vec3 page;
        void main(){ vec2 k = w.xz/R, q = k - vec2(.22,-.12); float a = .20*exp(-dot(q,q)*.75) + .42*exp(-dot(k,k)*2.4);
          a *= on*smoothstep(3.6,1.6,length(k)); 
          gl_FragColor = vec4(mix(page, vec3(.20,.23,.27), a),1.); }` }));
    this.ground.renderOrder = -10; this.land.add(this.ground);

    const pts = (n, extra) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute("seed", new THREE.BufferAttribute(Float32Array.from({ length: n }, rnd), 1));
      const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, px: { value: 800 }, ...extra.uniforms }, ...extra.shader }));
      m.frustumCulled = false; s.add(m); return m;
    };
    this.lights = pts(phone ? 700 : 1300, { uniforms: { size: { value: 0.5 }, low: { value: -1e6 }, late: { value: 0 }, intro: { value: -1 } }, shader: { blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float time, px, size, intro, late, low; varying float b; varying float s;
        void main(){ vec4 p = modelViewMatrix * vec4(position,1.); b = .62 + .38*sin(time*(1.2+seed*1.8)+seed*50.); s = seed;
        gl_PointSize = clamp(size*px/-p.z, 2.5, 60.); if (time-late < -position.y*intro+.9 || position.y < low) p.z = 1e5; gl_Position = projectionMatrix*p; }`,
      fragmentShader: `varying float b; varying float s; void main(){ float r = length(gl_PointCoord-.5)*2.; if(r>1.) discard;
        float g = smoothstep(.34,.18,r) + .5*pow(1.-r,2.2); vec3 c = mix(vec3(1.,.74,.36), vec3(1.,.90,.66), step(.6,s));
        gl_FragColor = vec4(c*g*b, 1.); }` } });

    // The formation: gold dust winds down around the shape of the tree, then drifts and falls.
    const D = phone ? 1500 : 3200, dg = new THREE.BufferGeometry();
    dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(D * 3), 3)); dg.setAttribute("q", new THREE.BufferAttribute(Float32Array.from({ length: D * 4 }, (_, i) => (i % 4 ? rnd() : i / 4 / D)), 4));
    this.dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, px: { value: 800 }, foot: { value: 5 }, band: { value: new THREE.Vector4(0, 5, 34.5, 2.1) } }, // band = from, to, winding, seconds
      vertexShader: `attribute vec4 q; uniform float time, px, foot; uniform vec4 band; varying float a, k;
        void main(){ float born = q.x*band.w, age = time-born, life = .55+1.3*q.y*q.y, u = foot*.05, y = mix(band.x,band.y,pow(q.x,.85)), t = q.x*band.z+step(.5,fract(q.x*1600.))*3.14159;
          vec3 o = vec3(sin(t),0.,cos(t)), r = vec3(o.z,0.,-o.x); float e = 1.-exp(-3.*max(age,0.));
          vec3 p = o*(.37*y+.18+u*.8) - vec3(0.,y,0.) + (o*(q.z*1.6-.3)+r*(1.2-q.w*2.2)+vec3(0.,q.y*1.6-.8,0.))*u*e - vec3(0.,u*2.2*age*age,0.);
          float on = step(0.,age)*step(age,life), fade = 1.-age/life; k = q.w; a = on*min(1.,fade*2.)*(.65+.35*sin(age*22.+q.z*40.));
          vec4 m = modelViewMatrix*vec4(p,1.); gl_PointSize = on*clamp(u*px/-m.z*(.35+1.5*q.w*q.w*q.w+1.6*exp(-age*9.))*(.4+.6*fade), 2., 90.); gl_Position = projectionMatrix*m; if (on < .5) gl_Position.z = 9e9; }`,
      fragmentShader: `varying float a, k; void main(){ vec2 p = abs(gl_PointCoord-.5)*2.; float d = length(p), ray = max(0.,1.-(p.x*p.y*26.+d*1.02)), c = max(smoothstep(.42,.1,d), ray*step(.35,k));
        gl_FragColor = vec4(mix(vec3(.86,.55,.07), vec3(1.,.86,.42), smoothstep(.35,.0,d)), c*a); }` })); this.dust.frustumCulled = false; this.dust.visible = false; s.add(this.dust);

    // Six little whirls of gold, reused in turn.
    const mg = new THREE.BufferGeometry(), MN = 6 * 190; mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MN * 3), 3)); mg.setAttribute("q", new THREE.BufferAttribute(Float32Array.from({ length: MN * 4 }, rnd), 4)); mg.setAttribute("slot", new THREE.BufferAttribute(Float32Array.from({ length: MN }, (_, i) => i % 6), 1));
    this.magic = new THREE.Points(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: { value: 0 }, px: { value: 800 }, S: { value: 1 }, spot: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, -99)) } },
      vertexShader: `attribute vec4 q; attribute float slot; uniform float time, px, S; uniform vec4 spot[6]; varying float a, k;
        void main(){ vec4 s = spot[int(slot+.5)]; float age = time-s.w, t = age-.7; vec3 o = vec3(sin(s.x),0.,cos(s.x)), r = vec3(o.z,0.,-o.x), c = o*(s.z+(S < 1. ? .05+.25*S : .17+.13*S)+.3*S) - vec3(0.,s.y,0.), p; k = q.w; c.y += .42*S*(1.-smoothstep(.34,.8,t));
          float th = q.x*6.283, z = q.y*2.-1., g = sqrt(1.-z*z);
          if (t < 0.) { float go = clamp((age-q.z*.28)/.42,0.,1.), rad = (1.-go*go*(3.-2.*go))*1.7+.12+.25*q.w; th += go*3.6; p = c+(r*cos(th)*g+vec3(0.,z,0.)+o*(sin(th)*g*.5+.35))*rad*S; a = smoothstep(0.,.25,go); }
          else { float life = .55+1.2*q.z, out_ = (.35+1.15*q.w)*(1.-exp(-3.4*t)); p = c+(r*cos(th)*g+vec3(0.,z,0.)+o*(sin(th)*g*.5+.4))*out_*S - vec3(0.,.45*t*t*S,0.); a = max(0.,1.-t/life); }
          a *= step(0.,age)*(.6+.4*sin(time*24.+q.x*40.)); vec4 m = modelViewMatrix*vec4(p,1.); gl_PointSize = a > .01 ? clamp(S*px/-m.z*(.10+.30*q.w*q.w), 4.5, 64.) : 0.; gl_Position = projectionMatrix*m; if (a <= .01) gl_Position = vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying float a, k; void main(){ vec2 p = abs(gl_PointCoord-.5)*2.; float d = length(p), ray = max(0.,1.-(p.x*p.y*26.+d*1.02)), c = max(smoothstep(.42,.1,d), ray*step(.35,k)); gl_FragColor = vec4(mix(vec3(.93,.62,.10), vec3(1.,.90,.52), smoothstep(.35,.0,d)), c*a); }` }));
    this.magic.frustumCulled = false; this.magic.visible = false; this.magic.renderOrder = 2; s.add(this.magic);

    // Snow lying on the boughs: soft pads that spread as flakes land, each in its own time. The tree underneath is untouched.
    const pg = snowPad(); this.pad = {}; for (const [k, n] of [["place", 4], ["look", 4], ["lim", 2]]) pg.setAttribute(k, (this.pad[k] = new THREE.InstancedBufferAttribute(new Float32Array(PADS * n), n))); pg.setAttribute("grown", (this.pad.grow = new THREE.InstancedBufferAttribute(this.padG, 1).setUsage(THREE.DynamicDrawUsage))); pg.instanceCount = 0;
    this.pads = new THREE.Mesh(pg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { snow: this.fir.material.uniforms.snow, fogColor: this.fir.material.uniforms.fogColor, fogNear: this.fir.material.uniforms.fogNear, fogFar: this.fir.material.uniforms.fogFar },
      // place = angle, y, radius, size. look = yaw, pitch, two random numbers.
      vertexShader: `attribute vec4 place, look; attribute vec2 lim; attribute float grown; varying vec2 p; varying vec3 A, S, N; varying float grow, h, f;
        void main(){ p = position.xy; h = look.z*40.; grow = grown*grown*(3.-2.*grown); if (grow <= 0.) { gl_Position = vec4(2.,2.,2.,1.); return; }
          vec3 o = vec3(sin(place.x),0.,cos(place.x)), r = vec3(o.z,0.,-o.x), d = o*sin(look.y) - vec3(0.,cos(look.y),0.); S = r*cos(look.x)+d*sin(look.x); A = d*cos(look.x)-r*sin(look.x); N = vec3(0.,sin(look.y),0.)+o*cos(look.y);
          float L = place.w*.5, dome = sqrt(max(0.,1.-min(1.,dot(p,p)))), t = p.y*.5+.5;
          vec3 w = o*place.z - vec3(0.,place.y,0.) + (A*p.y*1.05 + S*p.x*.82)*L*(.45+.55*grow) + N*L*(.10+dome*(.42+.10*sin(p.x*5.+h)+.08*sin(p.y*6.+h*2.))*grow) - vec3(0.,1.,0.)*L*(t*t*.42+p.x*p.x*.30);
          float rr = length(w.xz), top = max(.05, lim.x+lim.y*(-w.y-place.y)); if (rr > top) w.xz *= (top+(rr-top)*.12)/rr; // never swells out over an ornament
          vec4 q = viewMatrix*vec4(w,1.); f = -q.z; gl_Position = projectionMatrix*q; }`,
      fragmentShader: `uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec2 p; varying vec3 A, S, N; varying float grow, h, f;
        float h2(vec2 q){ return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 q){ vec2 i = floor(q), u = fract(q); u = u*u*(3.-2.*u); return mix(mix(h2(i),h2(i+vec2(1.,0.)),u.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),u.x),u.y); }
        void main(){ float r = length(p), a = atan(p.x,p.y); vec2 q = p*2.6+h;
          float R = .70+.11*sin(a*3.+h)+.08*sin(a*5.+h*1.7)+.26*(ns(q)-.5)+.12*(ns(q*3.1)-.5); R = min(R,.97); float e = R*(.06+.94*grow)-r, w = max(fwidth(e),.004), edge = clamp(e/w+.5,0.,1.); if (edge < .05) discard;
          float k = r/max(R,.2), l1 = ns(q*1.7+4.)-.5, l2 = ns(q*1.7+19.)-.5;
          vec3 n = normalize(N*(1.05-.75*k*k) + (S*p.x+A*p.y)*(.35+.9*k) + (S*l1+A*l2)*.75 + (S*(ns(p*34.+h)-.5)+A*(ns(p*34.+h+7.)-.5))*.38*smoothstep(26.,8.,f));
          float lit = clamp(.62+.42*dot(n,normalize(vec3(-.35,.85,.45))),0.,1.); lit *= mix(.80,1.,smoothstep(0.,.16,e));
          vec3 c = mix(vec3(.80,.86,.94), vec3(1.), smoothstep(.40,.80,lit)); gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear,fogFar,f)), edge); }` }));
    this.pads.frustumCulled = false; this.pads.visible = false; this.pads.renderOrder = -3; s.add(this.pads);

    // Snow, for whoever asks for it. Every flake is one real particle: it falls, and if it touches a bough it stays where it landed.
    const F = (this.flakeMax = phone ? 420 : 975), wg = new THREE.BufferGeometry(); wg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(F * 3).fill(1e6), 3)); wg.setAttribute("q", new THREE.BufferAttribute(new Float32Array(F * 4), 4)); // q = size, spare, how whole, lying
    this.bits = Array.from({ length: F }, () => ({ s: 0, t: 0, x: 0, y: 0, z: 0, v: 1, a: 0, k: rnd(), w: rnd() * 6.283, pad: -1, wait: rnd() * 2.4 })); // s: 0 waiting, 1 falling, 2 on a bough
    this.flakes = new THREE.Points(wg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 }, on: { value: 0 }, wide: { value: 10 } },
      vertexShader: `attribute vec4 q; uniform float px, on, wide; varying float a, R;
        void main(){ vec4 m = modelViewMatrix*vec4(position,1.); R = clamp(wide*(.00104+.00264*pow(q.x,1.6))*px/-m.z, 1.6, 16.)*.5*sqrt(q.z)*smoothstep(.2,.24,-m.z/wide); gl_PointSize = ceil(R*2.)+3.; // every size, small ones more often; room round the edge so no side is ever cut off
          a = step(.02,q.z)*step(.2,-m.z/wide)*on; m.xyz *= 1.-q.w*min(.02, .35/-m.z); gl_Position = projectionMatrix*m; }`, // lying flakes sit a touch in front of their needles
      // Plain round snow, pure white with a clean edge; the page turns a soft grey while it snows, so it shows.
      fragmentShader: `varying float a, R; void main(){ float d = length(gl_PointCoord-.5)*(ceil(R*2.)+3.), e = clamp(R-d+.5,0.,1.)*a; if (e < .01) discard; gl_FragColor = vec4(1.,1.,1.,e); }` }));
    this.flakes.frustumCulled = false; this.flakes.visible = false; s.add(this.flakes);

    // Loose sprigs that really fall: a flat plate in air, so they glide, flip and flutter by themselves.
    const LN = (this.looseMax = phone ? 220 : 480); this.loose = []; const lm = new THREE.InstancedMesh(looseLeaf(), new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { map: { value: this.sprigMap } },
      vertexShader: "varying vec2 v; varying float l; void main(){ v = uv; vec3 n = normalize(mat3(instanceMatrix)*normal); l = .62+.62*abs(dot(n,normalize(vec3(-.5,.6,.6))))+position.z*.5; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }",
      fragmentShader: "uniform sampler2D map; varying vec2 v; varying float l; void main(){ vec4 m = texture2D(map,v); if (m.a < .22) discard; gl_FragColor = vec4(mix(vec3(.03,.12,.08),vec3(.30,.60,.32),m.r)*l, smoothstep(.22,.5,m.a)); }" }), LN); lm.frustumCulled = false; lm.count = 0; this.looseMesh = lm;
    const ls = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
      vertexShader: "varying vec2 v; void main(){ v = uv*2.-1.; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 v; void main(){ float d = 1.-length(v); if (d < 0.) discard; gl_FragColor = vec4(.05,.08,.07,.5*d*d*(3.-2.*d)); }" }), LN);
    ls.frustumCulled = false; ls.count = 0; ls.renderOrder = 1; this.looseShade = ls; s.add(ls, lm);
  }

  snowing = false; snowK = 0; pileK = 0; snowRate = 1;
  padG = new Float32Array(PADS); padOn = new Uint8Array(PADS); // how far each clump has grown, and whether a flake has started it
  /** Falls and gathers on the branches while it is on; melts away after. Only ever on this screen. */
  snow(dt) {
    const ready = this.time > LEAF + OPEN + 0.6, rate = this.snowRate;
    this.snowK = clamp(this.snowK + (this.snowing ? dt / 2.5 : -dt / 1.6), 0, 1); this.pileK = clamp(this.pileK + (this.snowing ? (ready ? (dt * rate) / 20 : 0) : -dt / 4), 0, 1); this.pads.visible = this.pileK > 0;
    if (this.snowK !== this.paged) { const k = (this.paged = this.snowK), p = this.page.set(1 - 0.105 * k, 1 - 0.092 * k, 1 - 0.078 * k); // the page goes a very soft grey, only while it snows
      this.fir.material.uniforms.fogColor.value.copy(p); this.u.fogColor.value.copy(p); this.clear = new THREE.Color().setRGB(p.x, p.y, p.z, THREE.SRGBColorSpace); this.scene.fog.color.copy(this.clear); this.renderer.setClearColor(this.clear, 1); }
    this.fir.material.uniforms.snow.value = this.u.white.value = this.pileK; this.ground.material.depthWrite = !this.snowK;
    // Clumps grow out of the flake that landed on them. Boughs nobody has reached by late on (round the back, mostly) catch up by themselves.
    const M = this.pads.geometry.instanceCount, G = this.padG, on = this.padOn, look = this.pad.look.array, room = this.padRoom;
    if (this.pileK > 0 && this.snowing && !(this.roomAt > this.time)) this.makeRoom(M);
    if (this.pileK > 0) { for (let i = 0; i < M; i++) { if (this.snowing) { if (!on[i] && this.pileK > 0.35 + look[i * 4 + 3] * 0.6) on[i] = 1; if (on[i] && G[i] !== room[i]) G[i] = G[i] < room[i] ? Math.min(room[i], G[i] + (dt * rate) / 5) : Math.max(room[i], G[i] - dt / 2); } else if (G[i] > 0) G[i] = Math.max(0, G[i] - dt / 3.6); } this.pad.grow.needsUpdate = true; }
    else if (!this.snowing && this.padded) { G.fill(0); on.fill(0); this.pad.grow.needsUpdate = true; } this.padded = this.pileK > 0;
    if (!(this.flakes.visible = this.snowK > 0)) { for (const b of this.bits) { b.s = 0; b.a = 0; b.wait = rnd() * 2.4; b.old = false; } this.snowA = null; return; }
    this.flurry(dt, ready);
  }
  padRoom = new Float32Array(PADS).fill(1); roomAt = 0; clearOf = [];
  /** Snow never hides an ornament: clumps next to one stay small, and nothing lies in front of it. */
  makeRoom(M) {
    const pl = this.pad.place.array, S = this.S; this.roomAt = this.time + 0.4; this.padRoom.fill(1, 0, M);
    this.clearOf = [...this.where.keys()].map((id) => { const p = this.place(id); return [p.a, p.y, p.r + this.out]; });
    for (const [a, y, r] of this.clearOf) for (let i = 0; i < M; i++) {
      const e = i * 4, dy = pl[e + 1] - y, size = pl[e + 3], reach = 0.45 * S + size * 0.5; if (Math.abs(dy) > reach) continue;
      const da = pl[e] - a, dx = Math.atan2(Math.sin(da), Math.cos(da)) * r; const d = Math.hypot(dx, dy) - 0.45 * S; if (d < size * 0.5) this.padRoom[i] = Math.min(this.padRoom[i], clamp(0.12 + d / (size * 0.62), 0.12, 1));
    }
  }
  hides(b) { const a = Math.atan2(b.x, b.z); return this.clearOf.some(([oa, y, r]) => { const da = a - oa; return Math.hypot(Math.atan2(Math.sin(da), Math.cos(da)) * r, -b.y - y) < 0.62 * this.S; }); }
  /** Moves every flake. Falling ones hang in the air of the room; once on a bough they belong to the tree and turn with it. */
  flurry(dt, ready) {
    const c = this.cam, r = this.radius(c.y) + c.d, eye = this.camera.position.y, u = this.flakes.material.uniforms, M = this.pads.geometry.instanceCount, ca = Math.cos(c.a), sa = Math.sin(c.a), wide = (TAN * this.w) / this.h * 1.12;
    const turn = c.a - (this.snowA ?? c.a), cs = Math.cos(turn), sn = Math.sin(turn); this.snowA = c.a; u.wide.value = c.d * 2.5; u.on.value = this.snowK;
    const place = this.pad.place.array, P = this.flakes.geometry.attributes.position, Q = this.flakes.geometry.attributes.q, p = P.array, q = Q.array, G = this.padG, on = this.padOn, tiers = this.tiers, now = this.time;
    let ti = 0; const skin = (Y) => { if (Y < 0.3 || Y > this.foot) return -1; if (Y < tiers[ti].top || Y >= tiers[ti].end) { ti = tiers.findIndex((t) => Y < t.end); if (ti < 0) ti = tiers.length - 1; } return tierRadius(tiers[ti], Y) * 1.03 + 0.07; };
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i];
      if (b.s === 0) {
        if (!this.snowing || (b.wait -= dt) > 0) { q[i * 4 + 2] = 0; continue; }
        // Spread evenly over the picture: first where across the screen, only then how far away. Over the tree, most are at just the depth to come down on it.
        const across = rnd() * 2 - 1; let X = 0, Z = 0, ok = false, Y1 = null;
        if (ready && rnd() < 0.8) for (let n = 0; n < 5 && !ok; n++) { const Y = -(eye + r * TAN * (rnd() * 2.1 - 1.05)), rad = skin(Y); if (rad < 0) continue; X = across * r * wide; for (let m = 0; m < 3; m++) { Z = Math.sqrt(Math.max(0, rad * rad - X * X)); X = across * (r - Z) * wide; } if (Math.abs(X) < rad * 0.97) { ok = true; Y1 = Y; } }
        for (let n = 0; n < 6 && !ok; n++) { const far = n > 3 || rnd() < 0.35 ? c.d * (0.52 + 0.45 * rnd()) : c.d + rnd() * r; Z = r - far; X = across * far * wide; const w = skin(-eye); ok = n > 3 || !(w > 0 && Math.hypot(X, Z) < w); }
        const tall = (r - Z) * TAN, top = eye + tall * 1.2, low = eye - tall * 1.25; b.low = low; b.x = X * ca + Z * sa; b.z = Z * ca - X * sa;
        b.y = b.old ? top + rnd() * tall * 0.15 : low + (top - low) * rnd(); if (!b.old && Y1 !== null && b.y < -Y1) b.y = -Y1 + (top + Y1) * rnd(); b.old = true;
        b.s = 1; b.t = 0; b.a = 0; b.pad = -1; b.v = r * (0.105 + 0.05 * rnd());
      }
      b.t += dt;
      if (b.s === 1) {
        if (turn) { const x = b.x * cs + b.z * sn; b.z = b.z * cs - b.x * sn; b.x = x; }
        const sway = r * 0.01; b.x += Math.sin(now * 0.8 + b.w) * sway * dt; b.z += Math.cos(now * 0.7 + b.w * 2) * sway * dt; b.y -= b.v * dt; b.a = Math.min(1, b.a + dt * 2.5);
        const rad = Math.hypot(b.x, b.z), sk = skin(-b.y);
        if (sk > 0 && rad <= sk) { // touched a bough: it stays exactly here, and the snow grows from it
          b.s = 2; b.t = 0; const k = sk / Math.max(rad, 0.01); if (k < 1.5) { b.x *= k; b.z *= k; }
          const a = Math.atan2(b.x, b.z); let near = b.pad, bd = 1e9; const dist = (j) => { const da = a - place[j * 4], e = Math.atan2(Math.sin(da), Math.cos(da)) * rad; return Math.hypot(e, -b.y - place[j * 4 + 1] + place[j * 4 + 3] * 0.1) / place[j * 4 + 3]; };
          if (near < 0 || near >= M || dist(near) > 0.75) { near = -1; for (let j = 0; j < M; j++) { const d = dist(j); if (d < bd) { bd = d; near = j; } } if (bd > 0.9) near = -1; }
          b.pad = near; if (near >= 0 && ready) on[near] = 1; b.back = this.hides(b);
        } else if (b.y < b.low) { b.s = 0; b.wait = 0; }
      } else if (b.s === 2) { // lies there until the clump has closed over it; only then is it free to fall again
        const g = b.pad >= 0 ? G[b.pad] : 0; const small = b.pad < 0 || this.padRoom[b.pad] < 0.76; if (small ? b.t > 9 : g > 0.75 && b.t > 0.8) { b.a -= dt * (small ? 0.4 : 1.4); if (b.a <= 0) { b.s = 0; b.wait = 0; } }
      }
      const o = i * 3, e = i * 4; p[o] = b.x; p[o + 1] = b.y; p[o + 2] = b.z; q[e] = b.k; q[e + 2] = b.s ? b.a : 0; q[e + 3] = b.s > 1 && !b.back ? 1 : 0;
    }
    P.needsUpdate = Q.needsUpdate = true;
  }

  ornaments() {
    const rt = new THREE.WebGLRenderTarget(ATLAS, ATLAS, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
    this.renderer.initRenderTarget(rt);
    this.atlas = rt.texture;
    const skin = (size) => { const c = document.createElement("canvas"); c.width = c.height = size; const t = new THREE.CanvasTexture(c); Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter }); return t; };
    this.stamp = skin(CELL); this.pen = this.stamp.image.getContext("2d", { willReadFrequently: true });

    const fogColor = new THREE.Vector3(1, 1, 1);
    this.u = { atlas: { value: this.atlas }, per: { value: PER_ROW }, solo: { value: 0 }, S: { value: 1 }, turn: { value: 0 }, squash: { value: 0 }, time: { value: 0 }, swing: { value: 0 }, sway: { value: calm ? 0.008 : 0.035 },
      fogColor: { value: fogColor }, fogNear: { value: 1 }, fogFar: { value: 1 }, intro: { value: -1 }, late: { value: 0 }, wave: { value: new THREE.Vector4(0, 0, 1, 1e6) }, white: { value: 0 } };

    // Far away: every ornament is a camera-facing disc shaded as a glass ball.
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    this.at = {};
    for (const [k, size] of [["place", 3], ["tint", 3], ["born", 1], ["big", 1]]) {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * size), size);
      b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); this.at[k] = b;
    }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, alphaToCoverage: true,
      vertexShader: `attribute vec3 place, tint; attribute float born, big; uniform float time, intro, late; uniform vec4 wave; varying vec2 v; varying vec3 t, face, R, U, W; varying float f;
        void main(){ float rung = -99.; ${SW} float k = big*grow*(1.+jelly*1.4); face = vec3(sin(place.x),0.,cos(place.x)); vec3 c = face*(place.z+held*.4*k) - vec3(0.,place.y+.035-held*.42*k,0.);
          W = normalize(cameraPosition-c); R = normalize(cross(vec3(0.,1.,0.),W)); U = cross(W,R); v = position.xy*2.1; t = tint;
          vec4 q = viewMatrix*vec4(c + (R*v.x+U*v.y)*.43*k, 1.); f = -q.z; gl_Position = projectionMatrix*q; }`,
      fragmentShader: `uniform vec3 fogColor; uniform float fogNear, fogFar; varying vec2 v; varying vec3 t, face, R, U, W; varying float f; ${GLASS}
        void main(){ float d = length(v), w = fwidth(d); if (d > 1.+w) discard; float z = sqrt(max(0.,1.-d*d)); vec3 n = R*v.x+U*v.y+W*z;
          vec3 c = glass(t, n, W, face, .1, mix(.55,1.,smoothstep(-.6,.4,dot(n,face))), .85);
          gl_FragColor = vec4(mix(c, fogColor, smoothstep(fogNear,fogFar,f)), clamp((1.-d)/w+.5,0.,1.)); }` }));
    this.mesh.frustumCulled = false;

    // Close up: true geometry, one instanced mesh per shape.
    const mat = glassMaterial(this.u, CELL, 3); mat.transparent = true; // drawn after the shadows, so a shadow never falls on an ornament
    const build = (fine) => ornamentShapes(CELLS, fine).map((q) => { const m = new THREE.Mesh(q, mat); m.frustumCulled = false; m.visible = false; m.renderOrder = -1; return m; });
    this.sets = [build(false), build(true)]; this.tops = this.sets[1].map((m) => { const a = m.geometry.attributes.position; let y = 0; for (let i = 0; i < a.count; i++) y = Math.max(y, a.getY(i)); return y; }); // where each one's thread ends
    // light versions for the wide view, full detail up close
    // A soft shadow on the needles behind each one.
    const sg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
    sg.setAttribute("place", new THREE.InstancedBufferAttribute(new Float32Array(CELLS * 3), 3)); sg.setAttribute("born", new THREE.InstancedBufferAttribute(new Float32Array(CELLS), 1)); sg.instanceCount = 0;
    this.shade = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u,
      vertexShader: "attribute vec3 place; attribute float born; uniform float time, intro, late, S; varying vec2 v; varying float k; void main(){ v = position.xy*2.; vec3 o = vec3(sin(place.x),0.,cos(place.x)), r = vec3(o.z,0.,-o.x); vec3 w = o*(place.z+.22+.05*S) + vec3(0.,-place.y+(-.14+position.y*1.45)*S,0.) + r*(position.x*1.45+.07)*S - o*position.y*.5*S; k = smoothstep(.3,.75,dot(normalize(cameraPosition-w),o))*smoothstep(.9,2.4,place.z)*smoothstep(.45,.85,time-late-place.y*intro-fract(place.x*91.7+place.y*13.3)*.8*step(0.,intro))*smoothstep(.45,.85,time-born); gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }",
      fragmentShader: "uniform float white; varying vec2 v; varying float k; void main(){ float d = length(v); gl_FragColor = vec4(.0,.05,.05+.04*white,(.62-.40*white)*k*smoothstep(1.,.25,d)); }" }));
    this.shade.frustumCulled = false; this.shade.renderOrder = -2;
    this.scene.add(this.mesh, this.shade, ...this.sets.flat());

    // A tiny photo studio for cards, previews and shared pictures.
    this.soloSkin = skin(1024); this.soloPen = this.soloSkin.image.getContext("2d");
    this.soloU = { ...this.u, atlas: { value: this.soloSkin }, per: { value: 1 }, late: { value: -99 }, solo: { value: 1 }, S: { value: 1 }, turn: { value: -0.3 }, squash: { value: 0 }, fogNear: { value: 1e6 }, fogFar: { value: 2e6 } };
    const soloMat = glassMaterial(this.soloU, 1024, 16); this.soloScene = new THREE.Scene();
    this.solo = ornamentShapes(1).map((q) => { q.instanceCount = 1; const m = new THREE.Mesh(q, soloMat); m.frustumCulled = false; this.soloScene.add(m); return m; });
    this.soloShade = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: { value: 1 } },
      vertexShader: "varying vec2 v; void main(){ v = uv*2.-1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec2 v; uniform float k; void main(){ gl_FragColor = vec4(.12,.14,.17,.26*k*pow(max(0.,1.-length(v)),1.5)); }" }));
    this.soloShade.position.y = -0.72; this.soloShade.renderOrder = -1; this.soloScene.add(this.soloShade); this.studioCam = new THREE.PerspectiveCamera(16, 1, 0.1, 40);
    this.soloCam = new THREE.PerspectiveCamera(16, 1, 0.1, 20); this.soloCam.position.set(0, 0.1, 4.75); this.soloCam.lookAt(0, 0.07, 0);
    this.tints = COLORS.map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
  }

  /** Renders one ornament with a transparent background into a 2D canvas. */
  portrait(ctx, art, x, y, size) {
    const n = Math.min(1024, Math.round(size)), r = this.renderer;
    if (this.film?.width !== n) { this.film?.dispose(); this.film = new THREE.WebGLRenderTarget(n, n, { samples: 4 }); }
    paintSkin(this.soloPen, art, 1024, 16); this.soloSkin.needsUpdate = true; this.soloU.turn.value = -0.3; this.soloU.squash.value = 0; this.soloShade.visible = false; if (this.studio) this.studio.dirty = true;
    this.solo.forEach((m, i) => (m.visible = i === art.s));
    r.setRenderTarget(this.film); r.setClearColor(0, 0); r.clear(); r.render(this.soloScene, this.soloCam);
    const px = new Uint8Array(n * n * 4); r.readRenderTargetPixels(this.film, 0, 0, n, n, px); r.setRenderTarget(null); r.setClearColor(this.clear || "#ffffff", 1);
    const c = document.createElement("canvas"); c.width = c.height = n; const q = c.getContext("2d"), im = q.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { // flip, and undo premultiplied edges
      const a = ((n - 1 - j) * n + i) * 4, b = (j * n + i) * 4, k = px[a + 3] ? 255 / px[a + 3] : 0;
      im.data[b] = px[a] * k; im.data[b + 1] = px[a + 1] * k; im.data[b + 2] = px[a + 2] * k; im.data[b + 3] = px[a + 3];
    }
    q.putImageData(im, 0, 0); ctx.drawImage(c, x, y, size, size);
  }

  /** The tree now has this many ornaments. */
  setCount(n, born = false, gold = false) {
    const t = this.tree, first = t.count < 0, was = this.stride, old = t.count;
    if (n === old) return;
    const v = !first && this.homeView(), away = v && this.cam.d < v.d * 0.75; if (!first) this.follow = this.follow || !this.touched || Math.abs(this.cam.d - v.d) < v.d * 0.04;
    t.grow(n);
    this.plant(first ? 0 : this.foot);
    if (!first && !calm) { if (away) this.owed = true; else this.sparkle(); } // zoomed in, you see it when you come back out
    if (!first) this.lift += t.ground - this.groundY;
    this.groundY = t.ground;
    this.stride = Math.max(1, Math.ceil(n / MAX));
    if (first || this.stride !== was) this.fill(1); else { this.gold = gold && !calm; this.fill(old + 1, born); if (this.gold) for (let id = Math.max(old + 1, n - 5); id <= n; id++) this.conjure(id); this.gold = false; }
    this.placeLand();
    if (first && !calm) {
      for (const [u, late] of [[this.fir.material.uniforms, LEAF], [this.u, LEAF + 0.75], [this.lights.material.uniforms, LEAF + 0.2]]) { u.intro.value = OPEN / this.foot; u.late.value = late; }
      this.puff(0, this.foot, 34.5, FORM, this.foot);
    }
    this.reselect = true;
    if (first) { this.home(true); if (n) this.cam.a = this.place(n).a - 0.3; // open facing the newest one
      this.starA = this.cam.a;
      if (!calm) { this.cam.d *= 1.18; this.cam.a -= 1.1; this.fly({ ...this.homeView(), a: this.cam.a + 1.1 }, 4.2); } }
  }

  /** Gold sparkles gather in front of a branch, and somebody else's new ornament appears out of them. */
  conjure(id) {
    if (!this.bornAt.has(id)) this.bornAt.set(id, this.time + 0.7);
    const p = this.place(id), i = (this.spark = ((this.spark ?? -1) + 1) % 6), u = this.magic.material.uniforms, at = this.bornAt.get(id) - 0.7;
    u.spot.value[i].set(p.a, p.y, p.r, at); this.magicTo = Math.max(this.magicTo || 0, at + 3);
  }
  /** Sends gold dust winding down between two heights. */
  puff(from, to, turns, secs, size) { const u = this.dust.material.uniforms; u.band.value.set(from, to, turns, secs); u.foot.value = size; this.dustAt = this.time; this.dust.visible = true; }
  /** The tree just grew: the opening again, but only around the new part at the bottom. */
  sparkle() {
    const e = this.grown; this.owed = false; if (this.time < LEAF + OPEN + 0.4) return;
    if (!this.dust.visible || this.time - this.dustAt > 1.4) this.puff(Math.max(0, Math.min(e?.from ?? 1e9, this.foot * 0.8) - 0.3), this.foot, 15, GROW, Math.max(3.2, this.foot * 0.62));
    this.shedTo = this.time + GROW + 0.3;
  }

  plant(prev = 0) {
    const tiers = (this.tiers = [...this.tree.tiers]), last = tiers.at(-1), low = this.tree.ground - clamp(this.tree.ground * 0.12, 0.5, 1.4), k1 = 0.37 * low + 0.18;
    if (low - last.end > 0.6) tiers.push({ top: last.end, end: low, r0: last.r1 * 0.9, r1: k1, slope: (k1 - last.r1 * 0.9) / (low - last.end) });
    else tiers[tiers.length - 1] = { ...last, end: low, slope: (last.r1 - last.r0) / (low - last.top) };
    const end = (this.foot = low), n = this.lights.geometry.attributes.seed.count, p = this.lights.geometry.attributes.position;
    let seed = 11, t0 = 0, t1 = 0; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    // Whorls of branches from top to bottom; each carries side sprigs and a tip. Bigger trees get bigger branches, never more than we can draw.
    const area = end * end * 1.25, B = 0.42 * 1.2 ** Math.max(0, Math.ceil(Math.log(Math.sqrt((area * 9.6) / (0.66 * SPRIGS)) / 0.42) / Math.log(1.2))), L = B * 1.25; this.leafL = L; let N = 0;
    const put = (a, y, r, len, yaw, droop, shade, fresh) => { if (N >= SPRIGS) return; this.leaf.place.setXYZW(N, a, y, Math.max(0, r), len); this.leaf.look.setXYZW(N, yaw, droop, shade, fresh); this.leaf.grew.setXY(N++, t0 && t0 + (((a % 6.28319) + 6.28319) % 6.28319) * 0.07 + (yaw + 1) * 0.06, t1 && t1 + (a % 6.28319) * 0.07); };
    for (let i = 0; i < 16; i++) put(i * 2.4, 0.66 - (i % 4) * 0.1, 0.015, 0.34, 0, 2.98 - (i % 4) * 0.1, 0.95, 0.5); // the leader, pointing up at the star
    for (let i = 0; i < 40; i++) put(i * 2.39996, 0.18 + i * 0.013, 0.02 + i * 0.002, 0.2 + i * 0.006, (rnd() - 0.5) * 0.5, 2.5 - i * 0.034, 0.8 + rnd() * 0.25, 0.4);
    // The whorls already there stay exactly as they were; only the ones that are new sprout.
    const now = this.time, dy = B * 0.66, same = this.B === B, edge = (e) => e + dy * 0.4; this.B = B;
    if (prev && !calm) { this.growths = (this.growths || []).filter((g) => now - g.at < 6); this.growths.push((this.grown = { from: prev, to: end, at: now })); }
    let row = 0, M = 0; const chance = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); }; // its own dice, so the tree grows exactly as before
    for (let y = 0.5; y < end + dy * 0.4; y += dy) {
      seed = 11 + ++row * 7919; rnd(); rnd(); t0 = t1 = 0;
      if (prev && !calm) {
        const g = this.growths.find((g) => y >= edge(g.from) && y < edge(g.to));
        if (g) t0 = g.at + 0.22 + 0.55 * clamp((y - g.from) / Math.max(1, g.to - g.from), 0, 1); else if (!same || y > end * 0.72) t1 = now + 0.1;
      }
      const yy = Math.min(y, end), t = tiers.find((q) => yy <= q.end) || tiers.at(-1), R = tierRadius(t, yy), k = (yy - t.top) / (t.end - t.top), n = Math.max(6, Math.round((6.283 * R) / B)), V = Math.min(R * 0.92, B * 2.3), off = rnd() * 6.283;
      for (let j = 0; j < n; j++) {
        const a = off + ((j + rnd() * 0.55) / n) * 6.283, pitch = 1.32 - 0.3 * Math.min(1, y / 6) - rnd() * 0.2, tip = R * (0.9 + rnd() * 0.17), ty = yy + (rnd() - 0.5) * dy * 0.8, shade = (0.72 + 0.28 * k) * (0.85 + rnd() * 0.28), fresh = rnd() < 0.4 ? 0.4 + rnd() * 0.6 : 0.12;
        const at = (q) => [a, Math.max(0.12, ty - ((1 - q) * V) / Math.tan(pitch)), tip - (1 - q) * V], size = Math.min(L, 0.2 + y * 0.3);
        for (const [q, s] of [[0.22, 1.05], [0.42, 1], [0.6, 0.85], [0.76, 0.66]]) for (const w of [-1, 1]) put(...at(q + rnd() * 0.06), size * s, w * (0.72 + rnd() * 0.25), pitch - 0.12 + rnd() * 0.16, shade * (0.42 + 0.66 * q), fresh);
        put(...at(1 - (size * 0.8) / V), size, (rnd() - 0.5) * 0.2, pitch, shade * 1.16, fresh);
        for (const [i, q] of [0.5, 0.86].entries()) if (M < PADS && chance(row, j, i) < SNOWY) { const [pa, py, pr] = at(q + (chance(row, j, i + 2) - 0.5) * 0.16);
          this.pad.lim.setXY(M, tierRadius(t, py) + 0.06, t.slope); this.pad.place.setXYZW(M, pa, py, pr, size * (0.75 + 0.75 * chance(row, j, i + 4))); this.pad.look.setXYZW(M++, (chance(row, j, i + 6) - 0.5) * 1.1, pitch, chance(row, j, i + 8), chance(row, j, i + 10)); }
      }
    }
    this.leaf.place.needsUpdate = this.leaf.look.needsUpdate = this.leaf.grew.needsUpdate = true; if (prev && !calm) { this.coreK = Math.min(1, (this.coreK ?? 1) * (prev / end)); this.coreAt = now + 0.75; } this.fir.geometry.instanceCount = N;
    this.pad.lim.needsUpdate = this.pad.place.needsUpdate = this.pad.look.needsUpdate = true; this.pads.geometry.instanceCount = M;
    const ring = [new THREE.Vector2(0.001, -1.2)];
    for (const t of tiers) ring.push(new THREE.Vector2(t.top ? Math.max(0.02, t.r0 - B * 1.55) : 0.02, -t.top - (t.top ? 0.2 : 1.2)), new THREE.Vector2(Math.max(0.05, t.r1 - B * 1.55), -t.end + (t === tiers.at(-1) ? B * 0.9 : 0)));
    ring.push(new THREE.Vector2(0.001, -end + B * 1.1));
    this.core.geometry.dispose(); this.core.geometry = new THREE.LatheGeometry(ring, 48);
    this.core.material.side = THREE.DoubleSide;
    // A string of lights winding down at an even spacing.
    let y = 0.6, a = 0; const gap = Math.max(0.42, Math.sqrt((end * end * 1.13) / n) * 0.62), pitch = gap * 2.6; let i = 0;
    for (; i < n && y < end - B * 0.7; i++) {
      const t = tiers.find((q) => y < q.end) || tiers.at(-1), r = tierRadius(t, y) + 0.02;
      p.setXYZ(i, Math.sin(a) * r, -y, Math.cos(a) * r);
      const da = gap / Math.max(0.7, r); a += da; y += (da / 6.283) * pitch;
    }
    this.lights.geometry.setDrawRange(0, i); p.needsUpdate = true;
    this.lights.material.uniforms.size.value = clamp(gap * 0.6, 0.26, 3);
  }

  placeLand() {
    const g = this.tree.ground, end = this.foot, R = end * 0.37 + 0.2, size = Math.max(500, g * 9);
    this.ground.scale.setScalar(R * 4); this.ground.material.uniforms.R.value = R;
    this.camera.far = size * 3; this.camera.updateProjectionMatrix();
    this.trunkR = 0.09 + g * 0.032; this.trunk.scale.set(this.trunkR, g - end * 0.82, this.trunkR); this.trunk.position.y = -end * 0.82;
  }

  /** Where an ornament hangs now: its own slot, or wherever its owner dragged it. */
  place(id) {
    const at = this.held?.id === id ? [this.held.a, this.held.y] : this.data.get(id)?.at;
    const g = this.glides.get(id);
    if (g) { const k = ease(clamp(g.t, 0, 1)), m = (p) => g.from[p] + (g.to[p] - g.from[p]) * k; return { a: m("a"), y: m("y"), r: m("r") + Math.sin(k * Math.PI) * 0.35, t: g.to.t }; }
    if (!at) return this.tree.pos(id);
    const y = clamp(at[1], TOP, this.foot - 0.5), t = this.tiers.find((q) => y < q.end) || this.tiers.at(-1);
    return { a: at[0], y, r: tierRadius(t, y), t };
  }

  write(i, id, big, born, many) {
    const p = this.place(id), o = this.data.get(id), c = this.tints[o ? o.art.c : (id * 7 + (id >> 3)) % 10];
    this.at.place.setXYZ(i, p.a, p.y, p.r + OUT * Math.min(big, 1.6)); this.at.tint.setXYZ(i, c[0], c[1], c[2]);
    this.at.born.setX(i, born ? this.time : -99); this.at.big.setX(i, big);
    if (born) { const wait = (!calm && this.grown && p.y > this.grown.from - 0.4 ? 0.75 : 0) + (many ? ((id * 0.618) % 1) * 0.9 : 0) + (this.gold ? 0.7 : 0); this.at.born.setX(i, this.time + wait); this.bornAt.set(id, this.time + wait); }
  }

  fill(from, born) {
    const n = this.tree.count, base = Math.ceil(n / this.stride), big = Math.sqrt(this.stride);
    for (let i = Math.ceil((from - 1) / this.stride); i < base; i++) this.write(i, i * this.stride + 1, big, born, !calm && n - from > 1);
    this.mesh.geometry.instanceCount = base; this.hid = this.hid.filter((i) => i < base);
    for (const k in this.at) this.at[k].needsUpdate = true;
  }

  /** Zoomed out, ornaments are drawn larger and only a well-spaced selection is shown. Zooming in reveals the rest. */
  choose(level) {
    const S = 1.25 ** level, gap = 1.22 * S, n = this.tree.count, picked = [], grid = new Map(), key = (x, y, z) => Math.floor(x / gap) * 73856093 ^ Math.floor(y / gap) * 19349663 ^ Math.floor(z / gap) * 83492791;
    const tryIt = (id, force) => {
      const p = this.place(id), x = Math.sin(p.a) * p.r, z = Math.cos(p.a) * p.r, y = p.y; if (y < S * 0.95 + 0.2) return;
      if (!force) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of grid.get(key(x + i * gap, y + j * gap, z + k * gap)) || []) if ((q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2 < gap * gap) return;
      const c = key(x, y, z); if (!grid.has(c)) grid.set(c, []); grid.get(c).push([x, y, z]); picked.push(id);
    };
    const done = new Set(); for (const id of [...this.lately.keys(), ...this.hooks.first()]) if (id <= n && !done.has(id)) { done.add(id); tryIt(id); } // yours and the newest get first pick
    let bits = 6; while (1 << bits < n) bits++;
    const mask = (1 << bits) - 1; for (let i = 0; i <= Math.min(mask, 131071); i++) { const id = (Math.imul(i, 0x9e3779b1) >>> (32 - bits)) + 1; if (id <= n && !done.has(id)) { done.add(id); tryIt(id); } }
    return new Set(picked);
  }
  /** A little tree wears little ornaments; they reach full size as it grows. */
  get small() { return clamp(0.2 + this.foot * 0.026, 0.32, 1); }
  /** Follows the zoom: sets the ornament size, and swaps the selection when it has changed enough. */
  scaleUp(dt) {
    const real = this.h / (2 * TAN * this.cam.d), small = this.small, want = Math.max(small, (this.h * (this.w < 700 ? 0.042 : 0.054) * clamp(0.6 + this.foot * 0.014, 0.66, 1)) / real), k = this.S ? 1 - Math.exp(-dt * 9) : 1;
    this.S = this.S ? this.S * (want / this.S) ** k : want; this.u.S.value = this.S;
    const f = Math.max(0, Math.log(this.S) / Math.log(1.25)), now = this.level ?? -1;
    if (now < 0 || f > now + 1.1 || f < now - 0.1 || this.reselect) {
      const level = Math.max(0, now >= 0 && f <= now + 1.1 && f >= now - 0.1 ? now : Math.floor(f + 0.05)), was = this.shown; this.reselect = false;
      const next = level ? this.choose(level) : null; this.level = level; this.shown = next;
      if (now >= 0) { // pop newcomers in and shrink leavers away
        for (const id of this.near) { if (next && !next.has(id) && this.held?.id !== id) { this.visAt.set(id, -this.time); this.leaving.set(id, this.time); } }
        const old = was || null; if (old) { for (const [id, t] of this.visAt) if (t > 0 && this.time - t > 1) this.visAt.delete(id); this.fresh = old; } else this.fresh = null;
      }
      this.dirty = true;
    }
    for (const [id, t] of this.leaving) if (this.time - t > 0.32 || !this.shown || this.shown.has(id)) { this.leaving.delete(id); this.visAt.delete(id); this.dirty = true; }
    this.mesh.visible = real < 3.2; // from very far away the rest sparkle like glitter
  }

  /** Swaps the discs near the camera for real 3D ornaments. */
  dress() {
    const big = Math.sqrt(this.stride), n = this.sets[0].map(() => 0), fine = (this.S * this.h) / (2 * TAN * this.cam.d) > 64 ? 1 : 0, set = this.sets[fine], twig = this.hooksMesh.geometry, tp = twig.attributes.place, tl = twig.attributes.look, tg = twig.attributes.grew; let all = 0, tw = 0;
    this.sets[1 - fine].forEach((m) => (m.visible = false));
    for (const i of this.hid) this.at.big.setX(i, big);
    this.hid = []; this.where.clear(); const whole = (b) => { b.clearUpdateRanges(); b.whole = this.frameNo; b.needsUpdate = true; };
    for (const id of this.near) {
      const cell = this.slotOf.get(id), o = this.data.get(id); if (cell === undefined || !o) continue;
      const p = this.place(id), a = set[o.art.s].geometry.attributes, i = n[o.art.s]++;
      const R = (this.held?.id === id ? this.held.r : p.r) + OUT; this.where.set(id, { attr: a, i, n: all });
      a.place.setXYZ(i, p.a, p.y, R - OUT); a.cell.setX(i, cell); a.born.setX(i, this.bornAt.get(id) ?? -99); a.rung.setX(i, this.rungAt.get(id) ?? -99); const h = this.held?.id === id ? this.held : null; const g = this.glides.get(id), up = g ? Math.sin(clamp(g.t, 0, 1) * Math.PI) ** 0.6 : 0; a.hold.setXY(i, h ? h.lift : up, h ? h.lean : g ? clamp((g.from.a - g.to.a) * 0.5, -0.4, 0.4) * up : 0); a.vis.setX(i, this.visAt.get(id) ?? 0);
      this.shade.geometry.attributes.born.setX(all, this.leaving.has(id) ? 1e9 : Math.max(this.bornAt.get(id) ?? -99, this.visAt.get(id) ?? -99)); this.shade.geometry.attributes.place.setXYZ(all++, p.a, p.y, R - OUT);
      if (!h?.on && !g && !this.leaving.has(id)) { // three sprigs reaching from inside the tree to the end of the thread
        const L = 0.7 + 0.75 * this.S, base = p.r + this.out - (o.art.s === 3 ? 0 : 0.1) * this.S - L * 0.745, yy = p.y - (this.tops[o.art.s] * 0.92 - 0.045) * this.S - L * 0.312; // long enough to root in the tree, and its tip carries the end of the thread
        for (const [yaw, len, dr] of [[0, L, 1.42], [-0.42, L * 0.82, 1.3], [0.42, L * 0.82, 1.3]]) { tg.setXY(tw, Math.max(0, this.bornAt.get(id) ?? 0), 0); tp.setXYZW(tw, p.a, yy, Math.max(0, base), len); tl.setXYZW(tw++, yaw + Math.sin(id * 7.1) * 0.1, dr, 0.86 + 0.12 * Math.sin(id * 3.7), 0.35); }
      }
    }
    set.forEach((m, s) => { m.geometry.instanceCount = n[s]; m.visible = n[s] > 0; for (const k of ["place", "cell", "born", "rung", "hold", "vis"]) whole(m.geometry.attributes[k]); });
    twig.instanceCount = tw; tp.needsUpdate = tl.needsUpdate = tg.needsUpdate = true;
    this.shade.geometry.instanceCount = all; whole(this.shade.geometry.attributes.place); whole(this.shade.geometry.attributes.born); this.at.big.needsUpdate = true;
  }

  /** On huge trees the main sprigs are huge too, so close up we add a layer of life-size ones. */
  detail() {
    const { a, y, d } = this.cam, on = this.leafL > 2.2 && d < 26; this.twigs.visible = on; if (!on) return;
    const P = this.twigs.geometry.attributes, half = d * TAN * 1.3 + 1.5, wide = (half * this.w) / this.h + 1.5, step = Math.max(0.5, Math.sqrt((half * wide * 4) / FINE) * 1.05), h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
    const grid = 0.5 * 2 ** Math.ceil(Math.log2(step / 0.5)); let n = 0;
    for (let j = Math.floor(Math.max(0, y - half) / grid); j * grid < y + half && j * grid < this.foot; j++) {
      const t = this.tree.tiers.find((q) => j * grid < q.end) || this.tree.tiers.at(-1), r = tierRadius(t, j * grid), c = Math.max(6, Math.floor((6.28319 * r) / grid)), w = Math.min(c / 2, wide / grid), mid = Math.round((a / 6.28319) * c);
      for (let q = Math.floor(mid - w); q <= mid + w && n < FINE; q++, n++) {
        const i = ((q % c) + c) % c, L = 1.15 + h(i, j) * 0.6 + grid * 0.4, yy = (j + h(j, i)) * grid;
        P.place.setXYZW(n, ((i + h(i, j + 9)) / c) * 6.28319, yy - 0.4, Math.max(0, tierRadius(t, yy) - L * 0.22), L); P.look.setXYZW(n, (h(i + 3, j) - 0.5) * 1.2, 0.8 + h(i, j + 5) * 0.4, 0.72 + h(i + 7, j) * 0.4, h(i, j + 2) < 0.25 ? 0.5 : 0);
      }
    }
    P.place.needsUpdate = P.look.needsUpdate = true; this.twigs.geometry.instanceCount = n;
  }

  /** Works out which drawings are readable from here, and asks for the ones we lack. */
  look() {
    if (this.tree.count < 1) return;
    const { a, y, d } = this.cam, R = this.radius(y), px = this.h / (2 * TAN * this.renderer.getPixelRatio());
    const list = [];
    {
      const half = d * TAN * 1.35 + 1, wide = (half * this.w) / this.h + 1;
      // Distance is measured round the trunk, well past both edges of the screen, so turning the tree never uncovers a bare patch.
      const reach = this.shown ? 1e9 : wide * 2 + 3, turn = (v) => v - 6.283185 * Math.round(v / 6.283185);
      for (const t of this.tree.tiers) {
        if (t.end < y - half - 2 || t.top > y + half + 2) continue;
        const n = Math.min(t.size, this.tree.count - t.first);
        for (let i = 0; i < n; i++) {
          const dy = t.ys[i] - y; if (Math.abs(dy) > half) continue;
          const dx = turn(t.as[i] - a) * tierRadius(t, t.ys[i]); if (Math.abs(dx) > reach) continue;
          const id = t.first + i + 1; if (!this.moved.has(id) && (!this.shown || this.shown.has(id) || this.leaving.has(id))) list.push([dx * dx + dy * dy, id]);
        }
      }
      for (const id of this.moved) {
        if (this.shown && !this.shown.has(id) && !this.leaving.has(id) && this.held?.id !== id) continue;
        const p = this.place(id), dy = p.y - y, dx = turn(p.a - a) * p.r;
        if (Math.abs(dy) < half && Math.abs(dx) < reach) list.push([dx * dx + dy * dy, id]);
      }
      if (!this.shown) this.hooks.band(y - half, y + half); // far away we only show a chosen few, fetched by number
      list.sort((p, q) => p[0] - q[0]);
    }
    this.near = list.slice(0, CELLS).map((x) => x[1]);
    if (this.fresh !== undefined) { // anything not on show a moment ago pops in
      if (this.fresh) for (const id of this.near) if (!this.fresh.has(id) && !this.leaving.has(id) && !this.visAt.has(id)) this.visAt.set(id, this.time + Math.random() * 0.18);
      this.fresh = undefined;
    }
    const need = this.near.filter((id) => !this.data.has(id)); if (need.length) this.hooks.need(need);
    this.queue = this.near.filter((id) => this.data.get(id) && !this.slotOf.has(id));
    this.keep = new Set(this.near); if (this.held && !this.keep.has(this.held.id)) { this.near.push(this.held.id); this.keep.add(this.held.id); }
    this.detail(); this.dress();
  }

  stampSome() {
    if (!this.queue.length) return;
    const batch = this.queue.splice(0, phone ? 10 : 24);
    batch.forEach((id, k) => {
      while (this.cells[this.hand = ((this.hand ?? -1) + 1) % CELLS] && this.keep.has(this.cells[this.hand]));
      const old = this.cells[this.hand], cell = this.hand;
      if (old) this.slotOf.delete(old);
      this.cells[cell] = id; this.slotOf.set(id, cell);
      paintSkin(this.pen, this.data.get(id).art, CELL, 3);
      this.atlas.generateMipmaps = k === batch.length - 1;
      this.renderer.copyTextureToTexture(this.stamp, this.atlas, null, new THREE.Vector2((cell % PER_ROW) * CELL, Math.floor(cell / PER_ROW) * CELL));
    });
    this.dress();
  }

  // ---- ornaments other people drag: they lift off, sail round the tree and settle, instead of jumping
  glides = new Map(); lately = new Map();
  glide(id, from) {
    const to = this.place(id), da = Math.atan2(Math.sin(to.a - from.a), Math.cos(to.a - from.a)), way = Math.hypot(da * (from.r + to.r) * 0.5, to.y - from.y); if (way < 0.02) return;
    this.lately.set(id, this.time); this.reselect = true;
    if (!calm) this.glides.set(id, { from, to: { ...to, a: from.a + da }, t: 0, secs: clamp(0.8 + way * 0.09, 0.9, 2.2) });
  }
  glideAll(dt) {
    for (const [id, t] of this.lately) if (this.time - t > 20) this.lately.delete(id);
    if (!this.glides.size) return;
    for (const [id, g] of this.glides) { g.t += dt / g.secs; if (g.t >= 1 || this.held?.id === id) { this.glides.delete(id); this.rungAt.set(id, this.time); } this.addFar(id); }
    this.dirty = true; this.dress();
  }
  addData(list) { for (const o of list) { if (this.held?.id === o.id) continue; const old = o.at && this.data.get(o.id) && o.id <= this.tree.count && this.where.has(o.id) ? this.place(o.id) : null; this.data.set(o.id, o); if (old) { this.glides.delete(o.id); this.glide(o.id, old); } if (o.at) { this.moved.add(o.id); const j = (o.id - 1) / this.stride; if (Number.isInteger(j) && j < this.mesh.geometry.instanceCount) { const p = this.place(o.id); this.at.place.setXYZ(j, p.a, p.y, p.r + OUT); this.at.place.needsUpdate = true; } } } this.dirty = true; }

  /** Seconds until a newcomer touches its branch. */
  landing(id) { return calm ? 0 : Math.max(0, (this.bornAt.get(id) ?? -99) + 0.78 - this.time); }

  ring(id) { this.rungAt.set(id, this.time); this.dress(); }

  /** Sends a jelly ripple through every ornament, starting from this one. */
  ripple(id) { const p = this.place(id); this.u.wave.value.set(p.a, p.y, Math.max(1, this.radius(this.cam.y)), this.time); this.punchV += 26; }

  // ---- picking your own ornament up and moving it
  // While you carry it, an ornament glides over a smooth cone, not the stepped boughs, so nothing makes it jump.
  shell(y) { return 0.345 * y + 0.15; }
  get out() { return this.S < 1 ? 0.05 + 0.25 * this.S : 0.17 + 0.13 * this.S; } // how far an ornament hangs in front of the boughs
  spot(x, y, out) { // the point on that cone under the pointer, or its nearest edge if the pointer is off the tree
    const o = this.camera.position, d = this.ray.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera).sub(o).normalize();
    const lim = (t) => clamp(-(o.y + d.y * t), TOP, this.foot - 0.5), gap = (t) => Math.hypot(o.x + d.x * t, o.z + d.z * t) - this.shell(lim(t)) - out;
    // The gap shrinks, then grows again: find its lowest point, then the first crossing before it.
    let a = 0, b = Math.hypot(o.x, o.z) * 1.3;
    for (let i = 0; i < 34; i++) { const m = a + (b - a) / 3, n = b - (b - a) / 3; if (gap(m) < gap(n)) b = n; else a = m; }
    let t = (a + b) / 2;
    if (gap(t) < 0) { a = 0; b = t; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (gap(m) > 0) a = m; else b = m; } t = b; }
    return { a: Math.atan2(o.x + d.x * t, o.z + d.z * t), y: lim(t) };
  }
  grab(id, e) {
    const p = this.place(id), v = this.ray.set(Math.sin(p.a) * (p.r + this.out), -p.y, Math.cos(p.a) * (p.r + this.out)).project(this.camera);
    // Remember where on the ornament you took hold of it, so it never snaps to the pointer.
    this.held = { id, a: p.a, y: p.y, r: p.r, slack: p.r - this.shell(p.y), ox: ((v.x + 1) / 2) * innerWidth - e.clientX, oy: ((1 - v.y) / 2) * innerHeight - e.clientY,
      x: e.clientX, py: e.clientY, lift: 0, liftV: 5, lean: 0, leanV: 0, speed: 0, panX: 0, panY: 0, on: true };
    this.moved.add(id); this.flight = null; this.touched = true; this.spin = this.climb = 0; this.dirty = true;
  }
  carry(dt) {
    const h = this.held; if (!h) return;
    const near = (rate) => 1 - Math.exp(-dt * rate);
    if (h.on) {
      const c = this.cam, edge = (v, size) => { const m = Math.min(90, size * 0.11), k = v < m ? v / m - 1 : v > size - m ? (v - size) / m + 1 : 0; return k * Math.abs(k); };
      h.panX += (edge(h.x, innerWidth) - h.panX) * near(7); h.panY += (edge(h.py, innerHeight) - h.panY) * near(7);
      if (Math.abs(h.panX) + Math.abs(h.panY) > 0.002) { c.a += h.panX * dt * Math.min(1.4, (c.d * 0.5) / this.radius(c.y)); c.y += h.panY * dt * c.d * 0.8; this.clampCam(); this.aim(); }
      h.slack *= 1 - near(9);
      const s = this.spot(h.x + h.ox, h.py + h.oy, this.out + h.lift * 0.45 * this.S + h.slack), k = near(55), da = Math.atan2(Math.sin(s.a - h.a), Math.cos(s.a - h.a)) * k, dy = (s.y - h.y) * k;
      h.a += da; h.y += dy; h.r = this.shell(h.y) + h.slack;
      h.speed += ((da * h.r) / Math.max(dt, 0.004) - h.speed) * near(14);
      if (Math.abs(da) * h.r + Math.abs(dy) > 0.004) for (const id of this.near) { // brush past the neighbours and they wobble
        if (id === h.id || this.time - (this.rungAt.get(id) ?? -9) < 0.8) continue;
        const p = this.place(id); if (Math.abs(p.y - h.y) < 0.85 * this.S && Math.hypot(p.y - h.y, Math.sin(p.a - h.a) * p.r) < 0.85 * this.S) { this.rungAt.set(id, this.time); this.poke(id); this.hooks.brush(id); }
      }
    } else { h.speed *= 1 - near(12); const q = near(14); h.a += h.ta * q; h.ta *= 1 - q; h.y += h.ty * q; h.ty *= 1 - q; h.r += (this.place(h.id).r - h.r) * q; }
    // Springs, in small fixed steps so they feel the same at any frame rate.
    for (let left = dt; left > 0; left -= 0.004) {
      const q = Math.min(left, 0.004);
      h.liftV += (((h.on ? 1 : 0) - h.lift) * 240 - h.liftV * (h.on ? 24 : 15)) * q; h.lift += h.liftV * q;
      h.leanV += ((clamp(-h.speed * 0.075, -0.6, 0.6) - h.lean) * 120 - h.leanV * 11) * q; h.lean += h.leanV * q;
    }
    if (!h.on && Math.abs(h.lift) + Math.abs(h.liftV) * 0.05 + Math.abs(h.lean) + Math.abs(h.leanV) * 0.05 < 0.01) { this.held = null; this.dress(); return; }
    this.poke(h.id);
  }
  /** Updates one close-up ornament without touching the rest. */
  poke(id) {
    const at = this.where.get(id); if (!at) return;
    const { attr, i, n } = at, h = this.held?.id === id ? this.held : null, p = this.place(id), r = (h ? h.r : p.r) + OUT;
    const put = (b, ...v) => { b.array.set(v, i * v.length); if (b.whole !== this.frameNo) b.addUpdateRange(i * v.length, v.length); b.needsUpdate = true; };
    if (h) { put(attr.place, p.a, p.y, r - OUT); put(attr.hold, h.lift, h.lean); const s = this.shade.geometry.attributes.place; s.array.set([p.a, p.y, r - OUT], n * 3); if (s.whole !== this.frameNo) s.addUpdateRange(n * 3, 3); s.needsUpdate = true; }
    put(attr.rung, this.rungAt.get(id) ?? -99);
  }
  letGo() {
    const h = this.held; if (!h?.on) return; h.on = false; h.liftV = Math.min(h.liftV, -3);
    // Boughs overlap in steps, so try every height nearby and keep the one that ends up closest to your finger.
    const X = h.x + h.ox, Y = h.py + h.oy, v = this.ray, unit = innerHeight / (2 * TAN * this.cam.d), see = (a, y) => { const t = this.tiers.find((q) => y < q.end) || this.tiers.at(-1), r = tierRadius(t, y) + this.out; v.set(Math.sin(a) * r, -y, Math.cos(a) * r).project(this.camera); return [((v.x + 1) / 2) * innerWidth - X, ((1 - v.y) / 2) * innerHeight - Y, r]; };
    let to = { a: h.a, y: h.y }, best = 1e9; const span = 90 / unit + 0.6;
    for (let i = -50; i <= 50; i++) {
      const y = clamp(h.y + (i / 50) * span, TOP, this.foot - 0.5); let a = h.a, e;
      for (let k = 0; k < 5; k++) { e = see(a, y); a -= clamp(e[0] / (unit * e[2] * Math.max(0.35, Math.cos(a - this.cam.a))), -0.4, 0.4); }
      e = see(a, y); const miss = Math.hypot(e[0], e[1]) + Math.abs(i) * 0.02; if (miss < best && Math.cos(a - this.cam.a) > 0) { best = miss; to = { a: Math.atan2(Math.sin(a), Math.cos(a)), y }; }
    }
    const o = this.data.get(h.id), was = o.at; o.at = [+to.a.toFixed(4), +to.y.toFixed(3)]; h.ta = Math.atan2(Math.sin(to.a - h.a), Math.cos(to.a - h.a)); h.ty = to.y - h.y;
    if (!calm) this.shed(5, to.a, to.y, this.shell(to.y) + 0.1, 0.17 * this.S, 0.6);
    this.addFar(h.id); this.dress(); this.hooks.dropped(h.id, o.at, () => { o.at = was; if (!was) this.moved.delete(h.id); this.held = null; this.addFar(h.id); this.dirty = true; });
  }
  addFar(id) { const j = (id - 1) / this.stride, p = this.place(id); if (Number.isInteger(j)) { this.at.place.setXYZ(j, p.a, p.y, p.r + OUT); this.at.place.needsUpdate = true; } }

  // ---- leaves
  /** Your pointer brushes the needles it passes over; they bend away and spring back. */
  rustle(e) {
    if (calm || this.flight || this.studio || e.buttons || this.tree.count < 0) return;
    const b = this.brushAt, now = e.timeStamp; this.brushAt = { x: e.clientX, y: e.clientY, t: now }; if (!b || now - b.t > 120 || now === b.t) return;
    const k = (2 * TAN * this.cam.d) / innerHeight, vx = clamp(((e.clientX - b.x) * k * 1000) / (now - b.t), -30, 30), vy = clamp(((e.clientY - b.y) * k * 1000) / (now - b.t), -30, 30), p = this.spot(e.clientX, e.clientY, 0), r = this.shell(p.y), G = (this.gustTo ??= new THREE.Vector3()), c = Math.cos(this.cam.a), n = Math.sin(this.cam.a), power = 0.09;
    G.set(Math.sin(p.a) * r, -p.y, Math.cos(p.a) * r); const V = (this.pushV ??= new THREE.Vector3()); V.x += vx * c * power; V.z += -vx * n * power; V.y -= vy * power;
  }
  shed(n, a, y, r, size, burst = 1) { // let go of a few loose sprigs
    for (let i = 0; i < n; i++) {
      if (this.loose.length >= this.looseMax) { const old = this.loose.findIndex((f) => f.rest); if (old < 0) return; this.loose.splice(old, 1); } // a full floor swaps out its oldest leaf
      const b = a + (rnd() - 0.5) * 0.5, out = (3 + rnd() * 6) * burst;
      this.loose.push({ p: new THREE.Vector3(Math.sin(b) * r, -y, Math.cos(b) * r), v: new THREE.Vector3(Math.sin(b) * out, 1 + rnd() * 5 * burst, Math.cos(b) * out).multiplyScalar(size), q: new THREE.Quaternion().random(), w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(14), size: size * (0.7 + rnd() * 0.7), rest: 0, age: 0 });
    }
  }
  fall(dt) {
    const L = this.loose, n = new THREE.Vector3(), tq = new THREE.Vector3(), dq = new THREE.Quaternion(), M = new THREE.Matrix4(), sc = new THREE.Vector3(), base = -this.tree.ground, flat = new THREE.Quaternion(), at = new THREE.Vector3();
    for (let i = L.length - 1; i >= 0; i--) {
      const f = L[i], u = f.size, floor = base + u * 0.17; f.age += dt; if (f.rest > 1) { f.p.y = floor; continue; } // lying still
      for (let k = 0; k < 2 && !f.rest; k++) {
        const h = dt / 2; n.set(0, 0, 1).applyQuaternion(f.q); const vn = f.v.dot(n);
        // Air grips a flat sprig far more face-on than edge-on; that difference is what makes it swoop.
        f.v.addScaledVector(f.v, -0.7 * h).addScaledVector(n, -vn * Math.min(1, 6 * h)); f.v.y -= 11 * u * h;
        tq.crossVectors(n, f.v).multiplyScalar((-vn * 2.6) / (u * u)); f.w.addScaledVector(tq, h).multiplyScalar(1 - 1.5 * h).clampLength(0, 16);
        f.p.addScaledVector(f.v, h); const s = f.w.length(); if (s > 1e-3) f.q.premultiply(dq.setFromAxisAngle(tq.copy(f.w).divideScalar(s), s * h)).normalize();
        if (f.p.y < floor) { f.p.y = floor; f.rest = 0.001; f.up = new THREE.Vector3((rnd() - 0.5) * 0.7, 1, (rnd() - 0.5) * 0.7).normalize(); } // comes to rest a little tilted, never perfectly flat
      }
      if (f.rest) { f.rest += dt; n.set(0, 0, 1).applyQuaternion(f.q); dq.setFromUnitVectors(n, f.up); f.q.premultiply(dq.slerp(new THREE.Quaternion(), Math.exp(-dt * 9))); }
    }
    L.forEach((f, i) => this.looseMesh.setMatrixAt(i, M.compose(f.p, f.q, sc.setScalar(f.size * Math.min(1, f.age * 6)))));
    L.forEach((f, i) => { const h = f.p.y - base - f.size * 0.17, k = clamp(1 - h / (f.size * 5), 0.001, 1); this.looseShade.setMatrixAt(i, M.compose(at.set(f.p.x + f.size * 0.08, base + f.size * 0.01, f.p.z), flat, sc.setScalar(f.size * 1.25 * k))); });
    this.looseShade.count = L.length; this.looseShade.visible = L.length > 0; this.looseShade.instanceMatrix.needsUpdate = true;
    this.looseMesh.count = L.length; this.looseMesh.visible = L.length > 0; this.looseMesh.instanceMatrix.needsUpdate = true;
    const U = this.fir.material.uniforms, P = U.push.value, V = (this.pushV ??= new THREE.Vector3()), G = U.gust.value, to = this.gustTo;
    for (let i = 0; i < 4; i++) { const h = dt / 4; V.addScaledVector(P, -70 * h).multiplyScalar(1 - 13 * h); P.addScaledVector(V, h); }
    const reach = Math.max(0.55, this.cam.d * 0.07); P.clampLength(0, reach * 0.045); G.w = reach; if (to) { const k = 1 - Math.exp(-dt * 16); G.x += (to.x - G.x) * k; G.y += (to.y - G.y) * k; G.z += (to.z - G.z) * k; }
    if (!calm && Math.abs(this.spin) > 2.2 && rnd() < dt * 9) { const y = this.foot * Math.sqrt(rnd()); this.shed(1, rnd() * 6.28, y, this.shell(y), Math.max(0.16, this.cam.d * 0.018), 0.7); } // spin it hard and it sheds
  }

  // ---- the studio: one big ornament you paint directly
  openStudio(art) { this.studio = { art, dirty: true, turn: -2.6, turnV: 0, want: -0.18, sq: 0, sqV: 3, x: 0, y: 0, size: 0.4, to: { x: 0, y: 0, size: 0.6 }, t: 0, busy: false }; this.scene.visible = false; }
  closeStudio() { this.studio = null; this.scene.visible = true; this.dirty = true; }
  bounce(k = 1) { if (this.studio) this.studio.sqV += 3.2 * k; }
  studioFrame(dt) {
    const s = this.studio, u = this.soloU, cam = this.studioCam; s.t += dt; const k = 1 - Math.exp(-dt * 7);
    if (s.dirty) { s.dirty = false; paintSkin(this.soloPen, s.art, 1024, 16); this.soloSkin.needsUpdate = true; }
    for (const q of ["x", "y", "size"]) s[q] += (s.to[q] - s[q]) * k;
    const idle = s.busy || calm ? 0 : Math.sin(s.t * 0.8) * 0.1;
    if (!s.busy) for (let i = 0; i < 4; i++) { const q = dt / 4; s.turnV += ((s.want + idle - s.turn) * 38 - s.turnV * 7) * q; s.turn += s.turnV * q; } else s.turnV = 0;
    for (let i = 0; i < 4; i++) { const q = dt / 4; s.sqV += (-s.sq * 260 - s.sqV * 11) * q; s.sq += s.sqV * q; }
    const bob = s.busy || calm ? 0 : Math.sin(s.t * 1.3) * 0.012;
    u.turn.value = s.turn; u.squash.value = calm ? 0 : clamp(s.sq, -0.25, 0.25); this.solo.forEach((m, i) => (m.visible = i === s.art.s));
    const dist = 1.42 / s.size / (2 * Math.tan((8 * Math.PI) / 180)); cam.aspect = this.w / this.h; cam.position.set(0, 0.1 - bob, dist); cam.lookAt(0, 0.06 - bob, 0);
    cam.setViewOffset(this.w, this.h, -s.x * this.w, -s.y * this.h, this.w, this.h); cam.updateMatrixWorld();
    this.soloShade.visible = true; this.soloShade.position.y = -0.74 - bob; this.soloShade.material.uniforms.k.value = 1 - bob * 14;
    this.renderer.render(this.soloScene, cam);
  }
  /** Where a screen point lands on the ornament, in drawing coordinates, or null if it misses the paintable part. */
  touch(x, y) {
    const s = this.studio, cam = this.studioCam, g = this.solo[s.art.s].geometry, c = Math.cos(s.turn), n = Math.sin(s.turn);
    const back = (v) => v.set(v.x * c - v.z * n, v.y, v.z * c + v.x * n); // undo the turn done in the shader
    const from = back(cam.position.clone()), to = back(new THREE.Vector3((x / this.w) * 2 - 1, 1 - (y / this.h) * 2, 0.5).unproject(cam));
    this.probe ??= new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.FrontSide })); this.probe.geometry = g; if (!g.boundingSphere) g.computeBoundingSphere();
    const hit = new THREE.Raycaster(from, to.sub(from).normalize()).intersectObject(this.probe)[0]; if (!hit) return null;
    const m = g.attributes.mat.getX(hit.face.a), w = 200, q = [Math.round((hit.point.x + 0.5) * w), Math.round((0.5 - hit.point.y) * w)];
    return m === 1 || (m > 5 && m < 13) ? null : q.map((v) => clamp(v, 0, 200));
  }

  // ---- camera: orbits the trunk; d is the distance from the branches, not the trunk
  radius(y) { return 0.36 * clamp(y, 0, this.tree.tiers.at(-1).end) + 0.2; }
  homeView() {
    const g = this.tree.ground, k = 0.34 + g * 0.026, H = g + 0.8 + k * 2.6, W = 0.76 * this.foot + 1.6, usable = this.h > this.w ? 0.6 : 0.74, y = (g - k * 1.8) * 0.5 + (this.h > this.w ? 0 : g * 0.03);
    const far = Math.max(H / 2 / TAN / usable, W / 2 / TAN / (this.w / this.h) / 0.9);
    return { y: y + (20 * TAN * far) / this.h, d: far - this.radius(y) * 0.6 }; // 10 px above the middle, to leave room for the count
  }
  home(now) { const v = this.homeView(); if (now) Object.assign(this.cam, v); else { this.fly(v, 1.5); this.follow = true; } } // keeps fitting the tree if it grows on the way
  /** The same, but it takes a clear move to change its mind, so nothing flickers at the edge. */
  homeish(was) { return this.cam.d > this.homeView().d * (was ? 0.72 : 0.8); }
  get isHome() { return this.cam.d > this.homeView().d * 0.75; }

  fly(to, secs = 1.6) {
    const c = this.cam, from = { ...c }, end = { ...from, ...to };
    end.a = from.a + Math.atan2(Math.sin(end.a - from.a), Math.cos(end.a - from.a));
    const hop = Math.min(this.homeView().d, Math.max(from.d, end.d, Math.hypot(end.y - from.y, (end.a - from.a) * this.radius(end.y)) * 0.8));
    this.spin = 0; this.follow = false; this.touched = this.touched || secs < 4;
    return new Promise((done) => { this.flight = { from, end, hop, t: 0, secs: calm ? 0.01 : secs, done }; });
  }
  visit(id, secs) { const p = this.place(id); const d = Math.min((this.w < 700 ? 6.5 : 5.2) * this.small ** 0.6, this.homeView().d * 0.6); return this.fly({ a: p.a, y: this.keepY(p.y + (this.w < 700 ? 0.9 : 0.1) * this.small, d), d }, secs); }

  input(el) {
    const on = new Map(); let moved = 0, pinch = 0, lastT = 0, from = null, axis = "", wantY = 0;
    const stop = () => { this.flight = null; this.follow = false; this.touched = true; };
    el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); 
      if (!on.size && !this.held?.on ) { const id = this.pick(e.clientX, e.clientY); if (id && this.hooks.own(id)) { moved = 0; this.pressed = { id, e }; } }
      on.set(e.pointerId, e); if (on.size === 1) moved = 0; else { this.pressed = null; this.letGo(); } pinch = 0; this.spin = this.climb = 0; from = e; axis = ""; wantY = this.cam.y; });
    el.addEventListener("pointermove", (e) => {
      this.rustle(e);
      const p = on.get(e.pointerId);
      if (!p) { // hovering: whatever is under the pointer gives a little hop
        if (e.pointerType === "mouse" && !this.flight && e.timeStamp - (this.hoverT || 0) > 40) { this.hoverT = e.timeStamp; const id = this.near.length ? this.pick(e.clientX, e.clientY) : null; if (id !== this.over) { this.over = id; el.style.cursor = id ? (this.hooks.own(id) ? "grab" : "pointer") : ""; if (id && this.time - (this.rungAt.get(id) ?? -9) > 0.8) { this.rungAt.set(id, this.time); this.dress(); } } }
        return;
      }
      if (this.held?.on) { this.held.x = e.clientX; this.held.py = e.clientY; on.set(e.pointerId, e); return; }
      let dx = e.clientX - p.clientX, dy = e.clientY - p.clientY; on.set(e.pointerId, e);
      moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
      if (e.pointerType === "touch" && on.size === 1) { // a swipe is up-down or round, whichever it started as; a clear diagonal does both
        if (!axis) { const X = Math.abs(e.clientX - from.clientX), Y = Math.abs(e.clientY - from.clientY); if (X + Y >= 10) axis = Y > X * 1.2 ? "y" : X > Y * 1.2 ? "x" : "both"; }
        if (axis === "y") dx = 0; else if (axis === "x") dy = 0;
      }
      if (this.pressed) { this.grab(this.pressed.id, this.pressed.e); this.pressed = null; this.dress(); this.held.x = e.clientX; this.held.py = e.clientY; this.over = null; el.style.cursor = "grabbing"; this.hooks.lifted(this.held.id); return; }
      stop();
      if (on.size === 2) {
        const [a, b] = [...on.values()], s = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) this.zoom(pinch / s); pinch = s;
      }
      const k = (2 * TAN * this.cam.d) / innerHeight / on.size, r = this.radius(this.cam.y), dt = Math.max(8, e.timeStamp - lastT); lastT = e.timeStamp;
      const da = clamp((-dx * k) / Math.max(r, this.cam.d * 0.3), -0.5, 0.5);
      this.cam.a += da; wantY -= dy * k; this.cam.y = wantY; this.clampCam();
      if (pinch) { wantY = this.cam.y; this.bend = 0; } else { const o = wantY - this.cam.y, m = this.cam.d * 0.05 * this.free(this.cam.d); this.pulling = true; this.bend = m ? (Math.sign(o) * m * Math.abs(o)) / (Math.abs(o) + m * 2) : 0; } // past the end it stretches a little
      this.spin = this.spin * 0.6 + ((da / dt) * 1000) * 0.4; this.climb = (this.climb || 0) * 0.6 + ((-dy * k) / dt) * 400; // 400 = 1000 ms, times the 0.4 share of the newest move
      this.swingV += da * 5;
    });
    const up = (e) => {
      if (!on.delete(e.pointerId)) return;
      this.pulling = false; from = [...on.values()][0]; axis = ""; wantY = this.cam.y; pinch = 0; this.pressed = null; el.style.cursor = "";
      if (this.held?.on) return this.letGo();
      if (e.type === "pointerup" && moved < 6 && !on.size) { const id = this.pick(e.clientX, e.clientY); this.touched = true; this.hooks.tap(id); }
      else if (e.timeStamp - lastT > 90) this.spin = this.climb = 0;
      if (Math.abs(this.spin) > 0.6 && !on.size) this.hooks.whirl(Math.abs(this.spin));
    };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", (e) => {
      e.preventDefault(); stop();
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const f = Math.exp(clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.012 : 0.0018));
        if (f < 1) { // drift towards the cursor while zooming in
          const k = 2 * TAN * this.cam.d * (1 - f) / innerHeight;
          this.cam.a += ((e.clientX - innerWidth / 2) * k) / Math.max(this.radius(this.cam.y), 1.5) * 0.8; this.cam.y += (e.clientY - innerHeight / 2) * k;
        }
        this.zoom(f);
      } else { this.cam.a += e.deltaX * 0.0025; this.swingV += e.deltaX * 0.006; }
    }, { passive: false });
    el.addEventListener("keydown", (e) => {
      const s = this.cam.d * 0.08, k = { ArrowLeft: () => (this.spin = -0.8), ArrowRight: () => (this.spin = 0.8), ArrowUp: () => (this.cam.y -= s), ArrowDown: () => (this.cam.y += s), "+": () => this.zoom(0.85), "=": () => this.zoom(0.85), "-": () => this.zoom(1.18) }[e.key];
      if (k) { e.preventDefault(); stop(); k(); this.clampCam(); }
    });
  }
  zoom(f) { this.cam.d *= f; this.clampCam(); }
  clampCam() { const g = this.tree.ground; this.cam.d = clamp(this.cam.d, 2.6 * this.small ** 0.6, this.homeView().d * 1.4); this.cam.y = this.keepY(this.cam.y, this.cam.d); }
  free(d) { const D = this.homeView().d; return clamp((D * 0.8 - d) / (D * 0.25), 0, 1); }
  bend = 0; bendV = 0; pulling = false;
  /** The whole tree stays put when you can see all of it. The closer you are, the further up and down you may go. */
  keepY(y, d) { const g = this.tree.ground, h = this.homeView(), half = (d + this.radius(y) * 0.6) * TAN; if (d > h.d * 0.8) return h.y; const free = this.free(d); return clamp(y, h.y + (Math.min(h.y, half * 0.75 - 0.9) - h.y) * free, h.y + (Math.max(h.y, g + 0.6 - half * 0.6) - h.y) * free); }

  pick(x, y) {
    const v = new THREE.Vector3(), R = this.camera.position, ux = innerWidth / 2, uy = innerHeight / 2; let best = 1e9, hit = null;
    const test = (id) => {
      const p = this.place(id), sx = Math.sin(p.a), sz = Math.cos(p.a);
      v.set(sx * (p.r + this.out), -p.y, sz * (p.r + this.out));
      const dx = R.x - v.x, dz = R.z - v.z, dist = R.distanceTo(v);
      if ((dx * sx + dz * sz) / dist < 0.02) return;
      const size = (this.S * innerHeight) / (2 * TAN * dist); v.project(this.camera);
      const e = Math.hypot((v.x + 1) * ux - x, (1 - v.y) * uy - y);
      if (e < Math.max(16, size * 0.62) && e < best) { best = e; hit = id; }
    };
    if (this.near.length) this.near.forEach(test); else for (let i = 1; i <= this.tree.count; i += this.stride) test(i);
    return hit;
  }

  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const b = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.w = w; this.h = h;
    this.lights.material.uniforms.px.value = this.dust.material.uniforms.px.value = this.flakes.material.uniforms.px.value = this.magic.material.uniforms.px.value = b.y / (2 * TAN);
    if (this.tree.count >= 0 && !this.touched) this.home(true);
    this.dirty = true;
  }

  aim() {
    const c = { ...this.cam, y: this.cam.y + this.bend }, cam = this.camera, R = this.radius(c.y), r = R + c.d;
    cam.position.set(Math.sin(c.a) * r, Math.max(-this.tree.ground + 0.8, -c.y + c.d * 0.07), Math.cos(c.a) * r);
    cam.lookAt(0, -c.y - R * 0.07, 0); cam.updateMatrixWorld();
  }

  frame(dt) {
    if (this.studio) { this.studioFrame(dt); return; }
    if (this.tree.count < 0) return;
    this.time += dt; this.frameNo++; const c = this.cam, t = this.time;
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + dt / f.secs); const k = ease(f.t);
      c.a = f.from.a + (f.end.a - f.from.a) * k; c.y = f.from.y + (f.end.y - f.from.y) * k;
      // Pull back mid-flight so you see the tree sweep past.
      const base = Math.exp(Math.log(f.from.d) + (Math.log(f.end.d) - Math.log(f.from.d)) * k);
      c.d = base + Math.max(0, f.hop - Math.max(f.from.d, f.end.d)) * Math.sin(Math.PI * k) * 0.8;
      this.swingV += (f.end.a - f.from.a) * dt * 1.2 * Math.sin(Math.PI * f.t);
      if (f.t === 1) { this.flight = null; f.done(); }
    } else {
      if (!this.touched && !calm) c.a += dt * 0.07;
      if (this.follow && !this.held) { const v = this.homeView(), q = 1 - Math.exp(-dt * 2.6); c.y += (v.y - c.y) * q; c.d += (v.d - c.d) * q; if (Math.abs(v.d - c.d) < 0.002 * v.d) this.follow = false; }
      if (this.owed && this.isHome) this.sparkle();
      c.a += this.spin * dt; this.spin *= Math.exp(-dt * 1.5); this.swingV += this.spin * dt * 1.5;
      if (this.climb && !this.pulling) { const y = c.y + this.climb * dt; c.y = y; this.clampCam(); this.climb *= Math.exp(-dt * 2.6);
        if (Math.abs(y - c.y) > 1e-6) { if (this.free(c.d)) this.bendV = clamp(this.climb, -c.d * 0.6, c.d * 0.6); this.climb = 0; } else if (Math.abs(this.climb) < c.d * 0.002) this.climb = 0; }
    }
    this.punchV += (-this.punch * 130 - this.punchV * 9) * dt; this.punch += calm ? 0 : this.punchV * dt;
    this.camera.fov = FOV + this.punch; this.camera.updateProjectionMatrix();
    this.swingV += (-this.swing * 42 - this.swingV * 2.6) * dt; this.swing = clamp(this.swing + this.swingV * dt, -1, 1);
    this.lift *= Math.exp(-dt * 2.5); if (Math.abs(this.lift) < 0.001) this.lift = 0;
    const g = this.tree.ground; this.land.position.y = -g + this.lift;

    if (!this.pulling && (this.bend || this.bendV)) { for (let i = 0; i < 4; i++) { const q = dt / 4; this.bendV += (-this.bend * 150 - this.bendV * 24) * q; this.bend += this.bendV * q; } if (Math.abs(this.bend) + Math.abs(this.bendV) < 1e-3) this.bend = this.bendV = 0; }
    this.scaleUp(dt); this.aim(); this.carry(dt); this.glideAll(dt);
    const r = this.radius(c.y) + c.d, cam = this.camera;
    const far = Math.max(230, g * 3.2) + r;
    this.scene.fog.near = this.u.fogNear.value = r + 25 + g * 0.6; this.scene.fog.far = this.u.fogFar.value = far;
    Object.assign(this.fir.material.uniforms.fogNear, { value: this.scene.fog.near }); this.fir.material.uniforms.fogFar.value = far;
    const k = 0.34 + g * 0.026, pop = calm ? 1 : clamp((t - 0.1) * 1.6, 0, 1); this.star.position.y = k * 0.72 - 0.02; this.star.scale.setScalar(k * (1 + this.punch * 0.03) * Math.max(0.01, 1 + 2.7 * (pop - 1) ** 3 + 1.7 * (pop - 1) ** 2)); this.star.rotation.y = this.starA + (1 - pop) * 5; // fixed to the tree, so it turns with it
    this.u.time.value = this.lights.material.uniforms.time.value = t; this.u.swing.value = this.fir.material.uniforms.swing.value = calm ? 0 : this.swing; this.fir.material.uniforms.time.value = calm ? 0 : t;

    // The dark heart and trunk follow just behind the opening leaves.
    const open = calm ? 1 : clamp((t - LEAF - 0.25) / OPEN, 0, 1); this.core.visible = open > 0; if (t > (this.coreAt ?? 0)) this.coreK = 1 - (1 - (this.coreK ?? 1)) * Math.exp(-dt * 4); this.lights.material.uniforms.low.value = -this.foot * (this.coreK ?? 1) - 0.02; this.core.scale.setScalar(Math.max(0.01, open * this.coreK));
    const tr = calm ? 1 : clamp((t - LEAF - OPEN * 0.95) * 2, 0, 1), tb = Math.max(0.001, 1 + 2.7 * (tr - 1) ** 3 + 1.7 * (tr - 1) ** 2); this.trunk.visible = tr > 0; this.trunk.scale.x = this.trunk.scale.z = this.trunkR * tb;
    this.ground.material.uniforms.on.value = calm ? 1 : clamp((t - 0.4) / 2.6, 0, 1);
    if (this.dust.visible) { const u = this.dust.material.uniforms, q = t - this.dustAt; u.time.value = q; if (q > u.band.value.w + 2) this.dust.visible = false; }
    if (t < this.shedTo) { const n = (phone ? 12 : 22) * dt; if (rnd() < n) this.shed(1, rnd() * 6.28, this.foot * (0.8 + rnd() * 0.18), this.shell(this.foot * 0.9), clamp(this.foot * 0.03, 0.15, 0.9)); }
    if (!calm && t > LEAF && t < LEAF + OPEN) { const f = (t - LEAF) / OPEN, n = (phone ? 32 : 62) * dt; if (rnd() < n % 1 || n > 1) this.shed(Math.max(1, Math.round(n)), rnd() * 6.28, f * this.foot, this.shell(f * this.foot), this.foot * 0.03); }
    if ((this.magic.visible = t < (this.magicTo || 0))) { const u = this.magic.material.uniforms; u.time.value = t; u.S.value = this.S; }
    this.fall(dt); this.snow(dt);
    this.tick = (this.tick || 0) + dt;
    const key = `${c.a.toFixed(2)},${c.y.toFixed(1)},${c.d.toFixed(1)}`;
    if (this.tick > (this.leaving.size || this.fresh !== undefined ? 0.03 : 0.1) && (this.dirty || key !== this.seen)) { this.tick = 0; this.dirty = false; this.seen = key; this.look(); }
    this.stampSome();
    this.renderer.render(this.scene, cam);
    this.hooks.frame?.();
  }
}
export { Tree, UNIT_M };

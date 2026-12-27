// 丸と四角: アプリのアイコンの丸と四角が、アプリの部品(虫めがねと成分表、成分診断、カード、街)に形を変えていく。
// 色・角丸・影・ふち・つやは、アプリの画面に合わせた。絵のほとんどは「角の丸い四角」で、ぼかし・ふち・影・つやも1つのシェーダーでまとめて描く。動きは1枚ずつのばね。
// WebGLが使えない・「視差効果を減らす」設定・?flat のときは動かず、各段の静止画が並ぶ。
// 確認用: ?s=2.5 で、その場面に止めて表示する。
// vendor/three-lite.js は three.js 0.187.0 から、使う部品だけをまとめたもの(MIT, vendor/three-LICENSE.txt)。
const root = document.documentElement, query = new URLSearchParams(location.search);
if (root.classList.contains('three')) {
  const off = e => { console.error(e); root.classList.remove('three', 'ready'); };
  import('./vendor/three-lite.js').then(T => start(T)).catch(off);
}

const BOX = /* glsl */`
float box(vec2 p, vec2 b, vec4 r){ r.xy = p.x > 0. ? r.yz : r.xw; float k = p.y > 0. ? r.y : r.x; vec2 q = abs(p) - b + k; return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - k; }
float grain(vec2 c){ return (fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; }`; // r: 左上, 右上, 右下, 左下
// 窓: 次の場面は窓(広がっていく丸や四角)の内側だけに、いまの場面は外側だけに描く
const CLIP = /* glsl */`uniform vec2 res, wr; uniform vec4 wipe; uniform float side, veil, fade;
float window_(){ if (side == 0. || wipe.z <= 0.) return side > 0. ? 0. : fade; vec2 q = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr - wipe.xy; float s = sin(wr.x), c = cos(wr.x), w = clamp(.5 - box(mat2(c, -s, s, c) * q, wipe.zz, vec4(wipe.z * wr.y)) * dpr, 0., 1.) * veil; return side > 0. ? w : 1. - w; }`, MOVE = 'q -= tf.xy; q = tf.xy + mat2(cos(mv.z), sin(mv.z), -sin(mv.z), cos(mv.z)) * q * tf.z + mv.xy + vec2(0., tf.w);'
const V_PIECE = /* glsl */`precision highp float;
in vec3 position; in vec4 a, r, k, c, d, e; uniform vec2 res; uniform vec4 tf; uniform vec3 mv; out vec2 p; flat out vec2 b, so; flat out vec4 rr, C, D, E, K;
void main(){ b = a.zw * .5; p = position.xy * (a.zw + 4. + k.z * 5.); rr = min(r, min(b.x, b.y)); C = c; D = d; E = e; K = k; float s = sin(k.x), o = cos(k.x); so = vec2(s, o) * k.z * .55; vec2 q = a.xy + mat2(o, s, -s, o) * p; ${MOVE} gl_Position = vec4(q.x / res.x * 2. - 1., 1. - q.y / res.y * 2., 0., 1.); }`;
// C: 色と濃さ, D: ぼかしの終わりの色, E: ふちの色と濃さ, K: 傾き・つや・影・ふちの太さ
const F_PIECE = /* glsl */`precision highp float; in vec2 p; flat in vec2 b, so; flat in vec4 rr, C, D, E, K; uniform float dpr; out vec4 o;${BOX}${CLIP}
void main(){ float win = window_(); if (win < .004 || min(b.x, b.y) < .3) discard; float d = box(p, b, rr), in_ = clamp(.5 - d * dpr, 0., 1.); vec2 u = p / b;
  vec3 col = mix(C.rgb, D.rgb, smoothstep(0., 1., clamp(.5 + u.x * .16 + u.y * .38, 0., 1.)));
  if (K.y > 0.) { float m = min(b.x, b.y), ed = 1. - clamp(-d / (m * .75), 0., 1.), l = dot(u, vec2(-.45, -.75)); ed *= ed;
    col = mix(col, vec3(1.), K.y * (.42 * ed * max(l, 0.) + .20 * exp(-dot((u + vec2(.38, .5)) * vec2(1.5, 2.1), (u + vec2(.38, .5)) * vec2(1.5, 2.1))))); col *= 1. - K.y * .2 * ed * max(-l, 0.); }
  float line = clamp(.5 + (d + K.w) * dpr, 0., 1.) * E.a * step(.01, K.w), fa = in_ * max(C.a, line); col = mix(col, E.rgb, C.a > .01 ? line : 1.);
  float sa = 0.; if (K.z > 0.) { float f = box(p - so, b, rr); sa = .15 * (1. - smoothstep(-K.z * .9, K.z * 1.5, f)) + .07 * (1. - smoothstep(-1., 2.5, d)); sa *= C.a > .01 ? C.a : E.a; if (C.a < .01) sa *= 1. - in_; }
  float al = fa + sa * (1. - fa); if (al < .003) discard; o = vec4((col * fa + vec3(.05, .16, .13) * sa * (1. - fa)) / al + grain(gl_FragCoord.xy), al * win); }`.replaceAll('in_', 'inside');
const V_IMG = /* glsl */`precision highp float; in vec3 position; uniform vec4 a, tf; uniform vec3 mv; uniform vec2 res; uniform float rot, pad; out vec2 p, uv_; flat out vec2 b;
void main(){ b = a.zw * .5; p = position.xy * (a.zw + pad); uv_ = position.xy + .5; float s = sin(rot), k = cos(rot); vec2 q = a.xy + mat2(k, s, -s, k) * p; ${MOVE} gl_Position = vec4(q.x / res.x * 2. - 1., 1. - q.y / res.y * 2., 0., 1.); }`;
const F_IMG = /* glsl */`precision highp float; in vec2 uv_; uniform sampler2D map; uniform float alpha, dpr, cut; out vec4 o;${BOX}${CLIP}
void main(){ o = texture(map, uv_); o.a *= alpha * window_() * smoothstep(-.03, .03, uv_.y - cut); if (o.a < .004) discard; }`;
// 虫めがね: 丸が横に伸びて、成分名を最後まで大きく映す
const F_LENS = /* glsl */`precision highp float; in vec2 p; flat in vec2 b; uniform sampler2D map; uniform vec2 word; uniform float unit, ink, read, alpha, dpr, rot; out vec4 o;${BOX}${CLIP}
void main(){ float R = b.y, w = R * .2, d = box(p, b, vec4(R)), in_ = clamp(.5 - d * dpr, 0., 1.), glass = clamp(.5 - (d + w) * dpr, 0., 1.); vec2 u = p / b;
  vec2 q = p * (1. + .05 * u.y * u.y); vec3 col = mix(vec3(1.), vec3(.945, .985, .965), smoothstep(-.7, 1., u.y));
  float x0 = -word.x * .5 - 2. * unit, x1 = mix(x0, word.x * .5 + 2. * unit, read), hw = max((x1 - x0) * .5, .01), m = clamp(.5 - box(q - vec2((x0 + x1) * .5, 0.), vec2(hw, word.y * .56), vec4(min(hw, 1.8 * unit))) * dpr, 0., 1.);
  col = mix(col, mix(vec3(1., .91, .47), vec3(.99, .84, .30), clamp(q.y / word.y + .5, 0., 1.)), m * ink);
  vec2 t = q / word + .5; float a = t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1. ? texture(map, t, -.5).a : 0.; col = mix(col, vec3(.08, .50, .32), a * ink);
  float edge = -d - w; col *= 1. - .15 * exp(-max(edge, 0.) / (R * .10)) * (.6 - .6 * u.y); float gl = clamp(1. - abs(edge - R * .11) / (R * .045), 0., 1.); col += .42 * gl * smoothstep(-.1, -.8, u.y) * smoothstep(.55, -.55, u.x);
  float k = clamp(-d / w, 0., 1.); vec3 ring = mix(vec3(.29, .79, .57), vec3(.16, .66, .44), clamp(u.y * .5 + .5, 0., 1.)); ring += .20 * exp(-pow((k - .42) * 4., 2.)) * clamp(.45 - u.x * .15 - u.y * .8, 0., 1.);
  col = mix(ring, col, glass); vec2 so = vec2(sin(rot), cos(rot)) * R * .24; float sh = .24 * (1. - smoothstep(-R * .35, R * .5, box(p - so, b, vec4(R)))) * (1. - in_), al = in_ + sh; if (al * alpha < .004) discard; o = vec4((col * in_ + vec3(.04, .2, .14) * sh) / al, al * alpha * window_()); }`.replaceAll('in_', 'inside');
// 背景: 地のぼかし → 次の色が、丸や四角の形で広がる。アイコンの丸と四角は、首のところがなめらかにつながる
const V_BG = /* glsl */`precision highp float; in vec3 position; void main(){ gl_Position = vec4(position.xy * 2., 0., 1.); }`;
const F_BG = /* glsl */`precision highp float; uniform vec2 res; uniform float dpr, neck, top, time, veil; uniform vec3 a0, a1, a2, b0, b1, b2; uniform vec4 wipe, gA, gB; uniform vec2 wr; out vec4 o;${BOX}
float cut(float d){ return clamp(.5 - d * dpr, 0., 1.); }
mat2 turn(float a){ float s = sin(a), c = cos(a); return mat2(c, -s, s, c); }
vec3 wash(vec2 q, vec3 x, vec3 y, vec3 z){ vec2 u = q / res; vec3 c = mix(x, y, smoothstep(0., 1., u.y + (u.x - .5) * .16)); vec2 v = (q - res * vec2(.92 + .03 * sin(time * .3), .16)) / max(res.y * .42, 1.); return mix(c, z, .8 * exp(-dot(v, v) * 1.7)); }
vec3 icon(vec3 col, vec2 q){
  if (gA.z + gB.z < 1.) return col; vec2 pa = (q - gA.xy) / max(gA.z, 1.), pb = turn(gB.w) * (q - gB.xy); float a = length(q - gA.xy) - gA.z, b = box(pb, vec2(gB.z), vec4(gB.z * .3));
  float k = max(neck, .01), h = max(k - abs(a - b), 0.) / k, d = min(a, b) - h * h * k * .25;
  vec2 ps = q - vec2(0., gA.z * .10); float sa = length(ps - gA.xy) - gA.z, sb = box(turn(gB.w) * (ps - gB.xy), vec2(gB.z), vec4(gB.z * .3)); col = mix(col, vec3(.30, .42, .36), .13 * (1. - smoothstep(-gA.z * .10, gA.z * .22, min(sa, sb))));
  vec3 y = mix(vec3(.973, .925, .345), vec3(1., .835, .235), clamp((q.x - gB.x + q.y - gB.y) / gB.z * .3 + .5, 0., 1.)), g = mix(vec3(.79, .915, .72), vec3(.335, .80, .55), smoothstep(-1.1, 1.1, pa.x * .55 + pa.y * .85));
  y = mix(y, vec3(.55, .68, .30), .20 * (1. - smoothstep(0., gA.z * .16, a))); // 丸が落とす、うすい影
  col = mix(col, y, cut(d)); col = mix(col, g, cut(a)); return mix(col, vec3(1.), .55 * cut(a) * smoothstep(-1.6, -.4, a) * clamp(.35 - pa.x * .5 - pa.y * .6, 0., 1.)); }
void main(){ vec2 q = vec2(gl_FragCoord.x, res.y * dpr - gl_FragCoord.y) / dpr; vec3 col = wash(q, a0, a1, a2); if (abs(top) < .5) col = icon(col, q);
  if (wipe.z > 0.) { float w = box(turn(wr.x) * (q - wipe.xy), wipe.zz, vec4(wipe.z * wr.y)); col *= 1. - .12 * veil * exp(-abs(w) / 18.); vec3 n = wash(q, b0, b1, b2); if (top > .5) n = icon(n, q); n = mix(n, vec3(1.), .7 * smoothstep(-2.6, -.8, w)); col = mix(col, n, cut(w) * veil); } o = vec4(col + grain(gl_FragCoord.xy), 1.); }`;

async function start(T) {
  const $ = id => document.getElementById(id), { min, max, abs, sin, cos, exp, floor, PI, hypot, round } = Math;
  const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
  const tour = $('tour'), stage = $('stage'), dl = $('dl'), caps = [...stage.querySelectorAll('.cap')], ings = [...$('ings').children], reads = [...$('reads').children];
  const load = src => new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ng(new Error(src)); i.src = 'top/img/' + src; });
  const MONO = [['normal', [0]], ['thinking', [1, 2, 3]], ['happy', [5, 6, 7]], ['excited', [8]], ['love', [9]], ['excited', [10]]];
  const [scan_, ...monos] = await Promise.all([load('scan.webp'), ...MONO.map(m => load(`mono-${m[0]}.webp`))]);
  // 場面の番号(id)と、出てくる順番。6: 成分表を撮る写真
  const ORDER = [0, 6, 1, 2, 3, 4, 5], P = ORDER.map((_, id) => ORDER.indexOf(id)), LAST = ORDER.length - 1;
  const FACE = '"Hiragino Sans", Noto, sans-serif'; // アプリと同じ書体(iPhoneの標準)
  const probe = document.createElement('canvas').getContext('2d'), wideOf = f => { probe.font = `60px ${f}`; return probe.measureText('成分モノ、123').width; }, own = wideOf('"Hiragino Sans", monospace') !== wideOf('monospace');
  if (!own) await Promise.race([Promise.all([400, 600].map(w => document.fonts.load(`${w} 60px Noto`, '成分'))), new Promise(r => setTimeout(r, 3000))]).catch(() => {});

  const INK = '#1c1c1e', SUB = '#6b6f73', WHITE = '#ffffff', PAPER = '#f9f9f7', GREEN = '#30b77b', SOFT = '#ecf9f2', MINT = ['#94ebc9', '#4fc89d'], DEEP = ['#45c690', '#2ba970'], SUN = ['#ffe873', '#fbd03c'], CREAM = ['#fffdf4', '#f3eedd'];
  // 場面ごとの地の色: [上, 下, 右上のにじみ]
  const BG = [[PAPER, '#f3f7f2', '#fdf8dc'], ['#f7fbfe', '#d3e8f8', '#ffffff'], ['#e9f8ef', '#8fdcb8', '#f6fcf5'], ['#3a90ef', '#2cbcbf', '#5fb0f3'], ['#fff6ea', '#ffdcb4', '#fffbe9'], ['#a9d8fa', '#eef8fd', '#c4e5fb'], [PAPER, '#f3f7f2', '#fdf8dc']];
  const rgb = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

  const canvas = document.createElement('canvas'), renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  let dpr = min(devicePixelRatio, 3); renderer.setPixelRatio(dpr); renderer.outputColorSpace = T.LinearSRGBColorSpace ?? 'srgb-linear';
  const scene = new T.Scene(), cam = new T.Camera(), plane = new T.PlaneGeometry(1, 1), Ures = { value: new T.Vector2() }, Udpr = { value: dpr };
  const v4 = () => new T.Vector4(), v3 = () => new T.Vector3();
  const B = Object.fromEntries(Object.entries({ a0: v3(), a1: v3(), a2: v3(), b0: v3(), b1: v3(), b2: v3(), wipe: v4(), wr: new T.Vector2(), gA: v4(), gB: v4(), neck: 0, top: 0, time: 0, veil: 1 }).map(([k, value]) => [k, { value }]));
  const material = (v, f, u) => new T.RawShaderMaterial({ glslVersion: T.GLSL3, vertexShader: v, fragmentShader: f, uniforms: { res: Ures, dpr: Udpr, wipe: B.wipe, wr: B.wr, veil: B.veil, ...u }, transparent: true, depthTest: false, depthWrite: false, side: 2 });
  const add = (geo, mat, order) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const texture = im => { const t = im instanceof HTMLCanvasElement ? new T.CanvasTexture(im) : new T.Texture(im); t.flipY = false; t.colorSpace = T.NoColorSpace; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
  // 場面ごとの、窓の内か外か(side)と、少しだけの動き(tf: 中心, 大きさ, 上下)
  const PLACE = Array.from({ length: 7 }, () => ({ side: { value: 0 }, tf: { value: new T.Vector4(0, 0, 1, 0) }, mv: { value: new T.Vector3() }, fade: { value: 1 } })), Z = n => n === 6 ? .5 : n; // 写真の場面は、成分表の場面の下に描く
  add(plane, material(V_BG, F_BG, B), 0).material.transparent = false;

  // ---------- 形のならび。100ほどの目盛りで置く。o: t 傾き, g つや, s 影, b ふちの色, bw ふちの太さ(px), a 濃さ ----------
  const R = (x, y, w, h, r, c, o) => ({ x, y, w, h, r, c, ...o }), C = (x, y, d, c, o) => R(x, y, d, d, d / 2, c, o), hair = { b: '#dfe9e3', bw: .8 };
  const NAMES = ['水', 'BG', 'グリセリン', 'ヒアルロン酸Na', 'セラミドNP', 'フェノキシエタノール'], LEFT = -35, FS = 5.7, OPEN = 28, ROWS = on => { let y = -30.6; return NAMES.map((_, i) => { const h = i === on ? OPEN : 8.9; y += h; return y - h / 2; }); };
  const pen = document.createElement('canvas').getContext('2d'); pen.font = `600 100px ${FACE}`; const wide_ = t => pen.measureText(t).width / 100;
  const label = on => { const em = wide_(NAMES[on]), big = min(11.6, 73 / em); return { w: 100, h: 98, on, big, half: em * big / 2 + 8.6, rows: ROWS(on), p: [R(0, 2, 88, 88, 7.5, [WHITE, '#fdfefd'], { t: -.045, s: 5, ...hair }), { handle: 1, c: ['#43c48c', '#2aa56d'], w: 7, h: 24, r: 3.5, g: .7, s: 2.4 }] }; };
  const hand = (len, w, a, c, x = 0, y = 6) => R(x + sin(a) * len * .4, y - cos(a) * len * .4, w, len, w / 2, c, { t: a, s: .8 });
  const card = c => [R(0, 0, 98, 100, 9, WHITE, { s: 5, ...hair }), R(0, -19, 90, 54, 5.6, c)], mini = (a, k = .54) => a.map(q => q && { ...q, x: q.x * k, y: q.y * k - 20.6, w: q.w * k, h: q.h * k, r: Array.isArray(q.r) ? q.r.map(n => n * k) : q.r * k, s: (q.s || 0) * k });
  // 動画の再生バーと、要点の3行
  const player = [R(3.6, 3.6, 69, 1.5, .75, WHITE, { a: .75 }), { ...R(3.6, 3.6, 69, 1.5, .75, GREEN), play: 1 }, C(-38, 3.4, 8.4, WHITE, { s: 1 })], gist = w => [17.6, 28.8, 40].flatMap((y, i) => [C(-38, y, 7.6, SOFT, { b: '#cfe8da', bw: .8 }), R(-31 + w[i] / 2, y - 1.7, w[i], 2.5, 1.25, '#cfd9d4'), R(-31 + w[i] * .31, y + 2.3, w[i] * .62, 2, 1, '#e6ecea')]);
  const RAD = [[3, '保湿'], [1, '油分・バリア'], [1, '鎮静・肌荒れ'], [1, '美白・透明感'], [0, 'ハリ・弾力']], RR = 24, RY = 13, ray = (i, r) => [sin(i * PI * .4) * r, RY - cos(i * PI * .4) * r], reach = v => RR * (.07 + v / 3 * .93);
  const meat = (x, y, w, h, t, k, alt) => R(x, y, w, h, alt ? [k, 2.2, k, 2.2] : [2.2, k, 2.2, k], ['#ffd2bd', '#f8a78c'], { t, g: .8, s: 1.4 }), fat = (x, y, w, t) => R(x, y, w, 1.5, .75, '#fff1e8', { t, a: .85 }), leek = (x, y, t) => R(x, y, 6.4, 3, 1.4, ['#c5efaa', '#74cf83'], { t, g: .7, s: .7, b: '#eefbe2', bw: .7 });

  // 街: アプリの「買い物メモ」の絵と同じ並び
  function town() {
    const out = [], ground = 23, win = '#d3e6f5';
    [[-49, 21], [-37, 30], [-22, 36], [-9, 24], [44, 34]].forEach(([x, h], i) => { out.push(R(x, ground - h / 2, 11, h, [1, 1, 0, 0], ['#bcd7ef', '#cfe3f3'])); for (let j = 0; j < 3; j++) out.push(R(x + (j % 2 ? 2.4 : -2.4), ground - h + 4 + floor(j / 2) * 5, 2.6, 2.8, .4, win)); });
    out.push(C(37, -21, 23, '#fff0b4', { a: .55, up: .16 }), C(37, -21, 14, ['#ffe27a', '#f8c83c'], { g: .5, up: .16, sun: 1 }), R(-33, -17, 17, 5.6, 2.8, WHITE, { a: .92, up: .4 }), C(-34, -20, 8, WHITE, { a: .92, up: .4 }), C(-29.6, -18.8, 5.6, WHITE, { a: .92, up: .4 }));
    out.push(R(0, ground + 5, 420, 10.4, 0, ['#f2ebe0', '#eadfce']), R(0, ground + .4, 420, .5, 0, '#dfd3c1')); for (let i = -5; i < 6; i++) out.push(R(i * 11 - 2, ground + 5, .35, 10, 0, '#e0d4c2', { t: .5 }));
    out.push(R(-43, 12, 17, 22, .8, ['#fff6de', '#fbeccb']), R(-43, 1.2, 20.5, 5.4, [3.2, 3.2, .8, .8], ['#8dbdee', '#6ba4de'], { g: .3 }), R(-47, 10, 4, 4.6, .7, '#a7cdee', { b: WHITE, bw: .8 }), R(-39, 10, 4, 4.6, .7, '#a7cdee', { b: WHITE, bw: .8 }), R(-43, 18.6, 4.4, 8.6, [2.2, 2.2, 0, 0], '#c69a72'));
    out.push(R(-17.6, 15.2, 13, 15.6, .8, ['#f1e8fd', '#e2d4f7']), R(-17.6, 6.8, 15.8, 4.4, [2.8, 2.8, .7, .7], ['#b39ce8', '#9479d6'], { g: .3 }), R(-20.4, 14.4, 3.2, 3.8, .6, '#a7cdee', { b: WHITE, bw: .8 }), R(-14.8, 14.4, 3.2, 3.8, .6, '#a7cdee', { b: WHITE, bw: .8 }));
    out.push(R(-29, 17, 1.7, 12, .6, ['#c39a76', '#a97e5b']), C(-29, 7.4, 12.4, ['#a8dfb4', '#6fc791'], { g: .6 }), C(-25.6, 10, 7.4, ['#a8dfb4', '#7fcf9d'], { g: .5 }));
    out.push(R(-34.6, 11.4, 1.2, 24, .6, ['#7d8898', '#606b7b']), R(-34.6, -1.6, 4.6, 5.2, [1.2, 1.2, .6, .6], ['#fff0b0', '#ffd866'], { g: .4 }), R(-34.6, -4.6, 6, 1.4, .7, '#66717f'), R(-34.6, 23, 3.6, 1.1, .5, '#606b7b'));
    out.push(R(-49, 23, 1.8, 6, 0, '#7f8791'), R(-49, 15.6, 7, 10.4, [3.5, 3.5, 1, 1], ['#f7837a', '#e4574f'], { g: .6 }), R(-49, 14, 4.4, 1, .5, '#8f2f2b'), R(-49, 17.8, 3.6, 2.6, .4, '#ffe9e6'));
    out.push(R(24, -31, 13, 4.4, 2.2, WHITE, { a: .8, up: .62 }), C(22, -33, 6, WHITE, { a: .8, up: .62 }), C(25.6, -32.4, 4.8, WHITE, { a: .8, up: .62 }));
    // お店
    out.push(R(17, 8.2, 57, 30.4, [1, 1, .6, .6], ['#ffffff', '#eff3f1'], { s: 1.6 }), R(17, 22.8, 57, 1.4, 0, '#cdd7d3'));
    out.push(R(6.6, 10, 31.6, 21.4, 2.2, WHITE, { b: '#dce7e2', bw: .8, s: .5 }), R(6.6, 10, 28.8, 18.8, 1.4, ['#dcf3f8', '#bfe5ef']));
    const bottle = (x, y, c, h = 6) => [R(x, y - h / 2, 3.3, h, [1.1, 1.1, .6, .6], c, { g: .5 }), R(x, y - h - .7, 1.7, 1.7, .3, '#f4f7f6'), R(x, y - h * .4, 2.2, 1.7, .3, WHITE, { a: .85 })], pack = (x, y, c, w = 6) => [R(x, y - 1.8, w, 3.6, .8, c, { g: .5 }), R(x, y - 1.8, w * .5, 1.2, .5, WHITE, { a: .9 })];
    out.push(...bottle(-4, 9, ['#ffb8d4', '#f58ab8']), ...bottle(1.6, 9, ['#5fcb98', '#2fae76'], 7), ...pack(8.6, 9, SUN), ...bottle(15.6, 9, ['#a6cdfb', '#6ea6ee']), R(6.6, 9.5, 28.8, .9, 0, WHITE), ...pack(-3.4, 17.8, ['#ffc889', '#f7a04c'], 5), ...pack(3.2, 17.8, ['#c7b4f3', '#9c82de'], 5), ...bottle(9.4, 17.8, ['#a6cdfb', '#6ea6ee'], 5.4), ...pack(15.8, 17.8, ['#ffb8d4', '#f58ab8'], 6), R(6.6, 18.3, 28.8, .9, 0, WHITE), R(1, 8, 2.2, 26, 1, WHITE, { t: .5, a: .16 }));
    out.push(R(34.4, 11.4, 19, 23.6, [2.2, 2.2, .4, .4], WHITE, { b: '#dce7e2', bw: .8, s: .5 }), R(34.4, 11.9, 16, 21, [1.4, 1.4, .3, .3], ['#dcf3f8', '#bfe5ef']), R(34.4, 11.9, .9, 21, 0, WHITE), R(32.3, 12.6, .9, 5, .45, GREEN), R(36.5, 12.6, .9, 5, .45, GREEN), R(17, -4, 59, 2, 0, '#3f8f6b', { a: .16 }));
    for (let i = 0; i < 9; i++) out.push(R(17 + (i - 4) * 6.7, -7.6, 6.75, 9, [i ? 0 : 1.4, i < 8 ? 0 : 1.4, 3.3, 3.3], i % 2 ? ['#ffec86', '#f9d74c'] : ['#37bd86', '#2aa873'], { g: .35, s: .6 }));
    out.push(R(17, -16.8, 41, 9.6, [2.4, 2.4, 0, 0], ['#3cc48c', '#2db079'], { g: .25 }), R(-13.6, 21.2, 8.4, 4.8, [.6, .6, 1.4, 1.4], ['#d9ae83', '#bf9067'], { g: .4, s: .8 }), R(-13.6, 19, 8.8, 1, .5, '#b18358'));
    // お店の近くを示す点線
    const zx = 16, zy = ground + 5.6, zw = 82, zh = 8.6; out.push(R(zx, zy, zw, zh, zh / 2, ['#bfe6cc', '#d3eed9'], { a: .75 }));
    for (let i = 0; i < 34; i++) { const a = zw - zh, P = 2 * a + PI * zh, d = i / 34 * P; let x, y, t = 0; if (d < a) { x = -a / 2 + d; y = -zh / 2; } else if (d < a + PI * zh / 2) { t = (d - a) / (zh / 2); x = a / 2 + sin(t) * zh / 2; y = -cos(t) * zh / 2; } else if (d < 2 * a + PI * zh / 2) { x = a / 2 - (d - a - PI * zh / 2); y = zh / 2; } else { t = PI + (d - 2 * a - PI * zh / 2) / (zh / 2); x = -a / 2 + sin(t) * zh / 2; y = -cos(t) * zh / 2; } out.push(R(zx + x, zy + y, 2.8, .7, .35, GREEN, { t })); }
    out.push(R(0, ground + 20, 420, 20, 0, ['#8c97a8', '#98a2b1']), R(0, ground + 10.3, 420, .8, 0, '#c9c2b6')); for (let i = -4; i < 5; i++) out.push(R(i * 13, ground + 14, 7.4, .9, .3, WHITE, { a: .95 }));
    out.push({ sheet: 1, c: PAPER }, R(0, -37, 94, 14, 6, WHITE, { s: 3.2, b: '#8fdcb9', bw: 1.3, up: 1 })); return out;
  }
  const dot = (i, v) => { const [x, y] = ray(i, reach(v)); return C(x, y, 2.5, WHITE, { s: .9, b: '#5bbdf0', bw: 1 }); };
  const ART = [
    { w: 100, h: 100, p: [] }, label(2), label(4), label(5),
    { w: 100, h: 116, p: [R(0, 0, 100, 100, 0, WHITE, { a: 0 }), C(0, -47, 22, WHITE, { a: .20 }), C(0, -47, 17.4, WHITE, { s: 2.4 }), ...RAD.map(([v], i) => dot(i, v)), R(-25, 50, 41, 11.6, 5.7, WHITE, { a: .20, b: '#ffffff', bw: .7 }), R(23, 50, 51, 11.6, 5.7, WHITE, { a: .20, b: '#ffffff', bw: .7 }), C(-37.4, 50, 5.8, ['#c9f2b9', '#5fd49a'], { g: .8, s: .8 }), R(5, 50, 5.3, 5.3, 1.5, SUN, { t: .4, g: .8, s: .8 })] },
    { w: 98, h: 101, p: [...card([SOFT, '#dcf3e7']), ...mini([ R(0, -30, 178, .8, .4, '#8fa39a'), R(-25.5, -7, 22, 27, 5, MINT, { t: .5, g: 1, s: 2 }), R(25.5, -7, 22, 27, 5, MINT, { t: -.5, g: 1, s: 2 }), R(-31.6, 3.6, 21, 3, 1.5, SUN, { t: .5 }), R(31.6, 3.6, 21, 3, 1.5, SUN, { t: -.5 }), R(0, 7, 44, 62, [5, 5, 6, 6], MINT, { g: 1, s: 2.4 }), R(0, -22, 18, 9, [1, 1, 4.5, 4.5], ['#37a67b', '#49b98d']), R(0, -23.4, 15, 6.4, [1, 1, 3.2, 3.2], ['#2d9169', '#37a67b']), R(0, 17, 44, 4.4, 0, SUN), R(0, 24.4, 44, 2, 0, SUN), R(0, 35, 40, .5, .25, WHITE, { a: .55 }), R(10.6, -2, 11.6, 12, [1.4, 1.4, 4, 4], ['#b4f3da', '#6bd6ae'], { s: 1, g: .6 }), R(10.6, -5.4, 9.4, .5, .25, WHITE, { a: .8 }), C(0, -12, 2, SUN, { s: .5 }), C(0, -3, 2, SUN, { s: .5 }), C(0, 6, 2, SUN, { s: .5 }),
      ...[-13.5, 13.5].flatMap(x => [R(x, -27.4, 4.2, 12.6, 1.6, SUN, { g: .8, s: 1.2 }), R(x, -28.6, 4.2, 1, .3, '#d9a92a')]), R(-35, 27, 4.6, 5.8, [1.6, 3, 3, 3], ['#c4e6ff', '#79b9f2'], { t: .4, g: 1, s: .8 }), R(-30.4, 35.6, 3, 3.8, [1, 2, 2, 2], ['#c4e6ff', '#79b9f2'], { t: .4, g: 1, s: .6 })]), ...player, ...gist([56, 47, 40])] },
    { w: 98, h: 101, p: [...card(['#fffbe8', '#fdf1c2']), ...mini([ R(0, -34, 3.4, 9, 1.2, ['#5a6b64', '#40504a']), R(0, -38.6, 15, 5, 2.5, MINT, { g: 1, s: 1.2 }), R(-21, 35.4, 7.4, 15, 3.7, SUN, { t: .5, g: 1, s: 1.8 }), R(21, 35.4, 7.4, 15, 3.7, SUN, { t: -.5, g: 1, s: 1.8 }), R(-20.6, -24, 26, 22, [11, 11, 5, 5], SUN, { t: -.66, g: 1, s: 1.8 }), R(20.6, -24, 26, 22, [11, 11, 5, 5], SUN, { t: .66, g: 1, s: 1.8 }), C(0, 5, 66, MINT, { g: 1, s: 3 }), C(0, 5, 53, ['#3fae84', '#5cc69c']), C(0, 5, 51, CREAM, { b: '#ffffff', bw: 1 }),
      ...Array.from({ length: 12 }, (_, i) => { const a = i * PI / 6, q = i % 3 === 0; return R(sin(a) * 21.6, 5 - cos(a) * 21.6, q ? 1.9 : 1, q ? 5 : 2.6, q ? .95 : .5, q ? '#3aa67b' : '#a9c9ba', { t: a }); }), hand(17, 3.2, 5.24, ['#4a5a54', '#33423c'], 0, 5), hand(23, 2.4, 1.05, ['#4a5a54', '#33423c'], 0, 5), hand(24, .9, 3.6, '#f49a4a', 0, 5), C(0, 5, 5, SUN, { g: 1, s: .8 }), R(-11, -6, 20, 5, 2.5, WHITE, { t: -.72, a: .34 })]), ...player, ...gist([50, 58, 38])] },
    { w: 98, h: 101, p: [...card(['#fff3e8', '#ffe3ca']), ...mini([ R(30, -26, 40, 9, 4.5, SUN, { t: -.72, g: 1, s: 2.4 }), R(37.6, -32.8, 8, 2.8, 1.4, '#fff3e8', { t: -.72, b: '#e0b22e', bw: .8 }), R(18.6, -15.8, 9, 11.4, 2, ['#6fd6ae', '#3faf84'], { t: -.72, g: .8, s: 1 }), C(-6, 9, 69, MINT, { g: 1, s: 3.2 }), C(-6, 9, 60, ['#33544a', '#46695d']), C(-6, 9.8, 57, ['#4a6d61', '#37564c'], { b: '#5c8073', bw: .8 }),
      meat(-19, -4, 21, 12, .4, 6), fat(-20, -5.6, 11, .4), meat(4, -7, 21, 12, -.3, 6, 1), fat(4, -8.8, 12, -.3), meat(-21, 14, 19, 11, -.5, 5, 1), fat(-22, 12.8, 10, -.5), meat(-3, 9, 22, 12, .15, 6), fat(-3, 7, 12, .15), meat(12.6, 11, 16, 11, 1, 5), meat(-7, 25, 21, 10.6, .1, 5, 1), fat(-7, 23.6, 12, .1), leek(-10, 1.6, .8), leek(6, 1.4, -.6), leek(-26, 5, .2), leek(6, 20, .9), leek(-14, 18.6, -.7), leek(-7, -13.4, .3), leek(15, .6, .5),
      ...[-16, -5, 6].map((x, i) => R(x, -34 + (i % 2) * 3, 2.4, 10 - (i % 2) * 2, 1.2, WHITE, { a: .8, t: i % 2 ? .3 : -.3 }))]), ...player, ...gist([58, 44, 42])] },
    { w: 100, h: 88, town: 1, p: town() },
    { w: 100, h: 31, foot: 1, p: [...[-34.5, 0, 34.5].map(x => R(x, 0, 31, 31, 6, WHITE, { s: 3, ...hair })),
      R(-36.6, -5, 12, 15, 2.2, MINT, { t: -.1, g: .8, s: 1 }), R(-37.2, -8.4, 7, 1.2, .6, WHITE, { t: -.1, a: .9 }), R(-37, -5.4, 7, 1.2, .6, WHITE, { t: -.1, a: .9 }), R(-31.4, -3.4, 9.6, 12, 1.9, SUN, { t: .12, g: .8, s: 1.2 }), R(-31.2, -6, 5.4, 1.1, .5, '#c78f10', { t: .12, a: .55 }), R(-31.5, -3.4, 5.4, 1.1, .5, '#c78f10', { t: .12, a: .55 }),
      R(0, -5, 13, 16, [2.8, 2.8, .8, .8], MINT, { g: .9, s: 1.2 }), R(0, 3.2, 7.4, 7.4, .6, WHITE, { t: PI / 4 }), C(0, -6.6, 6, SUN, { g: .8, s: .6 }),
C(34.5, -8.6, 7.4, WHITE, { a: 0, b: '#3bb283', ring: 1.4 }), R(34.5, -3.2, 15.4, 13, [2, 2, 3.6, 3.6], SUN, { g: .9, s: 1.2 }), R(34.5, -8.4, 15.4, 2.4, [1.6, 1.6, .4, .4], ['#fff2a8', '#ffe67a']), C(34.5, -1.8, 6, ['#6fd6ae', '#35ad80'], { g: .7 }), R(34.5, -1.8, 3.2, .9, .4, WHITE), R(34.5, -1.8, .9, 3.2, .4, WHITE)] }
  ];
  // 成分表を撮る: アプリと同じ写真(ボトルとスマホ)。背景は透明なので、空色のカードの上のふちから、少しはみ出して見せる
  const PX = 9.14, PH = 1086 / PX, TOP = 205 / PX, CARD = { y: TOP / 2, h: PH - TOP }, SHUT = [(1140 - 326) / PX - 50, 940 / PX - PH / 2];
  ART.push({ w: 100, h: PH + 4, p: [R(0, CARD.y, 100, CARD.h, 9, ['#e3f1fd', '#aed3f5'], { s: 5, b: WHITE, bw: 1 })] });
  // 場面ごとに1枚の層。中の形は、いつも組み上がったまま動く。grp: まとめて大きさが変わる組
  const DECO = 2, TAIL = 12, FORMS = [[0], [1, 2, 3], [4], [5, 6, 7], [8], [9], [10]], KEYS = ['a', 'r', 'k', 'c', 'd', 'e'];
  const layers = FORMS.map((forms, n) => { if (!n) return null; const items = [], P0 = ART[forms[0]].p, add_ = (at, grp, only) => items.push({ at, grp, only, v: new Float32Array(9), m: new Float32Array(15) });
    if (n === 3) { for (let i = 0; i < 4; i++) add_(() => i); forms.forEach(f => { for (let i = 4; i < DECO + ART[f].p.length - TAIL; i++) add_(() => i, 'o' + f, f); }); for (let i = 0; i < TAIL; i++) add_(f => DECO + ART[f].p.length - TAIL + i); }
    else for (let i = 0; i < DECO + P0.length; i++) add_(() => i, n === 2 && i >= DECO + 3 && i < DECO + 8 ? 'rad' : n === 4 && i === DECO + P0.length - 1 ? 'note' : null);
    const buf = KEYS.map(() => new T.InstancedBufferAttribute(new Float32Array(items.length * 4), 4)), geo = new T.InstancedBufferGeometry(); geo.index = plane.index; geo.setAttribute('position', plane.attributes.position); KEYS.forEach((k, i) => geo.setAttribute(k, buf[i])); geo.instanceCount = items.length;
    return { n, items, buf, arr: buf.map(b => b.array), mesh: add(geo, material(V_PIECE, F_PIECE, PLACE[n]), Z(n) + .1), fresh: true }; });
  const groups = Object.fromEntries(['o5', 'o6', 'o7', 'rad', 'note', 'cap'].map(k => [k, { z: 0, d: 0, x: 0, y: 0 }]));

  // ---------- 文字と絵の部品 ----------
  const quad = (tex, order, f = F_IMG, more = {}, pad = 0, n = 0) => { const u = { map: { value: tex }, a: { value: v4() }, rot: { value: 0 }, pad: { value: pad }, alpha: { value: 1 }, cut: { value: -1 }, ...PLACE[n], ...more }; const m = add(plane, material(V_IMG, f, u), Z(n) + order / 10); m.u = u; m.visible = false; return m; };
  const draw = (w, h, fn) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const x = c.getContext('2d'); x.textBaseline = 'middle'; x.lineCap = x.lineJoin = 'round'; fn(x, c.width, c.height); c.k = c.width / c.height; return c; };
  // 1行の文字。[文字, 太さ, 大きさ, 色] を並べる
  const line = (...runs) => { const f = r => `${r[1]} ${r[2]}px ${FACE}`; let w = 8; for (const r of runs) { pen.font = f(r); r.w = pen.measureText(r[0]).width; w += r.w + (r[4] || 0); } const h = max(...runs.map(r => r[2])) * 1.3; return draw(w, h, x => { let at = 4; for (const r of runs) { at += r[4] || 0; x.font = f(r); x.fillStyle = r[3]; x.fillText(r[0], at, h * .53); at += r.w; } }); };
  // tags: 形に貼りついて一緒に動く絵。i: 何枚目の形か, f: 出る場面, h: 高さ, x, y: 形の中での位置
  const SCENE = [0, 1, 1, 1, 2, 3, 3, 3, 4, 5, 6], tags = [], tag = (im, i, f, h, x = 0, y = 0, o = {}) => { const n = SCENE[f[0]]; tags.push({ m: quad(texture(im), o.z || 3, F_IMG, {}, 0, n), n, k: im.k, i, f, h, x, y, a: 1, ...o }); return tags.at(-1); };
  // 成分表
  const L = [1, 2, 3], row = (im, x, y, o) => tag(im, 0, L, o.h, x, y, { soft: 1, ...o });
  row(line(['全成分', 600, 60, '#7dbd9d']), LEFT + 7.2, -37.2, { h: 6 });
  NAMES.forEach((n, i) => { const t = line([n + '、', 600, 90, '#74bf9c']), h = FS * 1.3; row(t, LEFT + h * t.k / 2 - .3, f => mix(-23.5 + i * 11.4, ART[f].rows[i], fly.open), { h, dev: 1, show: f => ART[f].on !== i || fly.open < .5 }); });
  tags.at(-7).dev = 1;
  const words = Object.fromEntries(L.map(f => { const im = line([NAMES[ART[f].on], 600, 150, '#000']); return [f, { map: texture(im), k: im.k }]; }));
  const lens = quad(words[1].map, 3.5, F_LENS, { word: { value: new T.Vector2(1, 1) }, unit: { value: 1 }, ink: { value: 1 }, read: { value: 1 } }, 0, 1);
  const badge = quad(texture(draw(160, 160, (x, w) => { const g = x.createLinearGradient(0, 20, 0, 140); g.addColorStop(0, '#4ccb95'); g.addColorStop(1, '#2ba970'); x.fillStyle = '#fff'; x.beginPath(); x.arc(80, 80, 74, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(80, 80, 62, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 14; x.beginPath(); x.moveTo(54, 82); x.lineTo(73, 101); x.lineTo(107, 63); x.stroke(); })), 3.6, F_IMG, {}, 0, 1);
  const PLAY = draw(120, 120, x => { x.fillStyle = GREEN; x.strokeStyle = GREEN; x.lineWidth = 8; x.beginPath(); x.moveTo(50, 40); x.lineTo(80, 60); x.lineTo(50, 80); x.closePath(); x.fill(); x.stroke(); }), NUM = ['1', '2', '3'].map(n => line([n, 600, 64, '#1f8f5f']));
  // 成分診断
  const T4 = [4], W6 = 600; 
  tag(draw(200, 200, (x) => { const g = x.createLinearGradient(0, 20, 0, 180); g.addColorStop(0, '#5fb1fb'); g.addColorStop(1, '#2f80ee'); x.fillStyle = g; x.beginPath(); x.moveTo(100, 18); x.bezierCurveTo(118, 58, 154, 88, 154, 126); x.arc(100, 126, 54, 0, PI); x.bezierCurveTo(46, 88, 82, 58, 100, 18); x.fill(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 10; x.beginPath(); x.arc(100, 126, 34, PI * .62, PI * .95); x.stroke(); }), 2, T4, 11.4);
  tag(line(['うるおいキープ型', W6, 110, WHITE]), 0, T4, 13, 0, -29);
  const penta = (x, r, k = () => 1) => { x.beginPath(); for (let i = 0; i < 5; i++) { const q = r * k(i); x.lineTo(400 + sin(i * PI * .4) * q, 400 - cos(i * PI * .4) * q); } x.closePath(); };
  tag(draw(800, 800, x => { x.fillStyle = 'rgba(255,255,255,.07)'; penta(x, 380); x.fill(); x.strokeStyle = 'rgba(255,255,255,.5)'; for (const r of [1, .69, .38]) { x.lineWidth = r === 1 ? 5 : 3.4; penta(x, 380 * r); x.stroke(); } x.lineWidth = 2.6; x.strokeStyle = 'rgba(255,255,255,.34)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(400, 400); x.lineTo(400 + sin(i * PI * .4) * 380, 400 - cos(i * PI * .4) * 380); x.stroke(); } }), 0, T4, RR * 800 / 380, 0, RY, { z: .9 + 1.2 });
  tag(draw(800, 800, x => { const g = x.createLinearGradient(0, 40, 0, 620); g.addColorStop(0, 'rgba(255,255,255,.86)'); g.addColorStop(1, 'rgba(255,255,255,.5)'); penta(x, 380, i => reach(RAD[i][0]) / RR); x.fillStyle = g; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 9; x.stroke(); }), 0, T4, RR * 800 / 380, 0, RY, { z: 2.2, grp: 'rad' });
  RAD.forEach(([, t], i) => { const [x, y] = ray(i, RR), im = line([t, W6, 64, WHITE]), h = 5.6, w = h * im.k / 2, at = [[0, y - 4.6], [x + 1 + w, y - 1.4], [x + 3 + w * .5, y + 5], [x - 3 - w * .5, y + 5], [x - 1 - w, y - 1.4]][i]; tag(im, 0, T4, h, ...at); });
  tag(line(['うれしい', W6, 62, WHITE], ['5', W6, 88, WHITE, 18]), 8, T4, 8, 3.2); tag(line(['気をつけたい', W6, 62, WHITE], ['2', W6, 88, WHITE, 18]), 9, T4, 8, 3.6);
  // 記事: 再生の印と番号
  { const at = layers[3].items.length - TAIL - DECO; tag(PLAY, at + 2, [5, 6, 7], 8.4); for (let i = 0; i < 3; i++) tag(NUM[i], at + 3 + i * 3, [5, 6, 7], 5.6); }
  ['記事', '保存', '買い物メモ'].forEach((t, i) => tag(line([t, W6, 60, INK]), i, [9], 5.9, 0, 9.6));
  // 街の看板とお知らせ
  { const p = ART[8].p, sign = p.findIndex(q => q.y === -16.8), note = p.length - 1, u = .1; tag(draw(560, 100, x => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(6, 26, 78, 56, 12); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.moveTo(32, 24); x.lineTo(32, 14); x.lineTo(58, 14); x.lineTo(58, 24); x.stroke(); x.strokeStyle = '#2db079'; x.lineWidth = 11; x.lineCap = 'butt'; x.beginPath(); x.moveTo(45, 38); x.lineTo(45, 70); x.moveTo(29, 54); x.lineTo(61, 54); x.stroke(); x.fillStyle = '#fff'; x.font = `600 62px ${FACE}`; x.fillText('ドラッグストア', 106, 55, 450); }), sign, [8], 6);
    tag(draw(1220, 182, x => { x.translate(-6, -11); const g = x.createLinearGradient(30, 30, 150, 180); g.addColorStop(0, '#94ebc9'); g.addColorStop(1, '#3fbf8f'); x.fillStyle = g; x.beginPath(); x.roundRect(30, 32, 140, 140, 40); x.fill(); const s = x.createRadialGradient(70, 60, 0, 70, 60, 90); s.addColorStop(0, 'rgba(255,255,255,.55)'); s.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = s; x.fill(); x.save(); x.translate(-6, -14); x.strokeStyle = '#fff'; x.lineWidth = 9.5; x.stroke(new Path2D('M68 84h14l13 60h52l12-44H87')); x.fillStyle = '#fff'; for (const a of [103, 138]) { x.beginPath(); x.arc(a, 163, 8, 0, 7); x.fill(); } x.fill(new Path2D('M87 100h72l-12 44H96z')); x.restore(); x.fillStyle = INK; x.font = `600 55px ${FACE}`; x.fillText('買い物メモに3件のアイテムがあります', 206, 105, 960); }), note, [8], 14, 0, 0, { grp: 'note' }); }
  const bang = quad(texture(draw(260, 260, x => { x.strokeStyle = '#f9cf3e'; x.lineWidth = 13; for (const a of [-2.5, -1.95, -1.2, -.65]) { x.beginPath(); x.moveTo(130 + cos(a) * 92, 150 + sin(a) * 92); x.lineTo(130 + cos(a) * 120, 150 + sin(a) * 120); x.stroke(); } const g = x.createLinearGradient(0, 80, 0, 220); g.addColorStop(0, '#ffe873'); g.addColorStop(1, '#f9cb35'); x.fillStyle = g; x.beginPath(); x.arc(130, 150, 70, 0, 7); x.fill(); x.fillStyle = INK; x.textAlign = 'center'; x.font = `700 104px ${FACE}`; x.fillText('!', 130, 153); })), 4.5, F_IMG, {}, 0, 4);
  { const w = 914, h = 1086, q = 9 * PX, y = TOP * PX; tag(draw(w, h, x => { x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - q); x.arcTo(w, h, w - q, h, q); x.lineTo(q, h); x.arcTo(0, h, 0, h - q, q); x.closePath(); x.clip(); x.drawImage(scan_, 0, 0, w, h); }), 0, [10], PH, 0, -TOP / 2, { z: 1.5 });
    // シャッターの光の輪
    tag(draw(200, 200, x => { x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 9; x.beginPath(); x.arc(100, 100, 92, 0, 7); x.stroke(); }), 0, [10], 13.5, SHUT[0], SHUT[1] - CARD.y, { z: 2, grp: 'cap' }); }
  // 撮る → 調べる: スマホに写った成分表のところ(CUT: 写真の中の中心, 一辺, 傾き)が、そのまま持ち上がって次の成分表になる
  const CUT = { x: 1016 - 326, y: 468, s: 312, t: -8.5 * PI / 180 }, IN = 84;
  tag(draw(600, 600, (x, w) => { const k = w / CUT.s; x.beginPath(); x.roundRect(0, 0, w, w, 40); x.clip(); x.translate(w / 2, w / 2); x.scale(k, k); x.rotate(-CUT.t); x.drawImage(scan_, -CUT.x, -CUT.y, 914, 1086); }), 0, [1, 2, 3], IN, 0, 0, { z: 3.2, shot: 1 });
  // シャッターを切ったときの、画面の白いまたたき
  tag(draw(457, 543, x => { x.scale(.5, .5); x.fillStyle = '#fff'; x.beginPath(); [[787, 238], [1170, 180], [1315, 810], [927, 885]].forEach(([a, b]) => x.lineTo(min(a - 326, 914), b)); x.fill(); }), 0, [10], PH, 0, -TOP / 2, { z: 1.8, flash: 1 });
  // 丸の中の、裏の小さい字
  const tiny = quad(texture(draw(1200, 1200, (x, w) => { x.beginPath(); x.arc(w / 2, w / 2, w * .455, 0, 7); x.clip(); x.fillStyle = '#17684a'; x.font = `600 25px ${FACE}`; const t = '水、グリセリン、BG、セラミドNP、ヒアルロン酸Na、フェノキシエタノール、', k = x.measureText(t).width; for (let r = 0; r < 28; r++) for (let c = -1; c < 3; c++) x.fillText(t, c * k - r * 170 % k, 44 + r * 42); })), 3);
  const free = quad(texture(line(['無料', 700, 200, '#17684a'])), 3, F_IMG, {}, 0, 5); free.k = 0; { const t = line(['無料', 700, 200, '#17684a']); free.k = t.k; }
  const mono = monos.map((im, i) => ({ n: [0, 1, 3, 4, 5, 6][i], m: quad(texture(im), 4, F_IMG, {}, 0, [0, 1, 3, 4, 5, 6][i]), k: im.width / im.height, f: MONO[i][1], z: i ? 1 : 0, vz: 0, x: null }));

  // ---------- 構図 ----------
  let W = 1, H = 1, HL = 1, wide = false, box = [], stands = [], goals = [], icon = [], sheetTop = 0;
  const pic = query.has('pic');
  const frameOf = f => { const A = ART[f], b = box[SCENE[f]]; if (A.town) { const u = wide ? min(b.w / 100, (sheetTop - b.y) / 90) : min(W / 98, (sheetTop - b.y) / 84); return { u, x: wide ? b.x + b.w / 2 : W / 2, y: sheetTop - 41.6 * u, b }; } if (A.foot) { const u = min(b.w / 100, b.h / 96); return { u, x: b.x + b.w / 2, y: b.y + b.h - 16 * u, b }; } const u = min(b.w / A.w, b.h / A.h); return { u, x: b.x + b.w / 2, y: b.y + b.h / 2, b }; };
  // iPhoneのSafariは、送るとアドレスバーが縮んで、画面の下の安全域が 0 から 34px ほどに変わる。説明の位置がそのたびに動くと絵と重なるので、
  // バーが出ているときの値に決めておく。見出しや説明の位置がほかの理由で変わったときは、絵も並べ直す
  const safe = document.createElement('i'); safe.className = 'safe'; document.body.append(safe); let sab = null, sig = '';
  const inset = () => { root.classList.toggle('low', caps[0].clientHeight <= 600); const more = innerHeight - caps[0].clientHeight, v = more < 3 ? safe.offsetHeight : sab ?? max(0, safe.offsetHeight - more); if (v !== sab) { sab = v; stage.style.setProperty('--sab', v + 'px'); } };
  let size = force => {
    const w = stage.clientWidth, h = caps[0].clientHeight, l = stage.clientHeight, at = caps.map(c => [...c.children].map(e => e.offsetTop + e.offsetHeight)).join(); if (!force && w === W && h === H && l === HL && at === sig) return false; sig = at; W = w; H = h; HL = l; wide = (innerWidth >= 900 || W >= H * 1.25) && !pic;
    renderer.setSize(W, HL, false); Ures.value.set(W, HL); const bar = dl.offsetHeight + 26;
    box = []; caps.forEach((c, p) => { box[ORDER[p]] = (() => { if (pic) return { x: 16, y: 16, w: W - 32, h: H - 32 }; if (wide) return { x: W * .48, y: H * .08, w: W * .46, h: H * .84 }; const a = c.querySelector('h1,h2'), b = c.querySelector('.txt'), y = a.offsetTop + a.offsetHeight + 14; return { x: 16, y, w: W - 32, h: max(120, (b ? b.offsetTop : H - bar) - y - 16) }; })(); });
    sheetTop = pic ? H * .94 : wide ? H * .87 : box[4].y + box[4].h - 4;
    goals = ART.map((A, f) => { const { u, x, y, b } = frameOf(f), out = [], big = max(b.w, b.h), lift = A.town ? min(46 * u, max(0, y - 44.6 * u - b.y)) : 0;
      if (f && f < 5) out.push(C(x + b.w * .5, y - b.h * .34, big * .9, WHITE, { a: f < 4 ? .30 : .07 }), R(x - b.w * .5, y + b.h * .46, big * .74, big * .74, big * .13, WHITE, { t: .5, a: f < 4 ? .20 : .06 })); else if (f > 4 && f < 8) out.push(C(x + b.w * .5, y - b.h * .36, big * .8, WHITE, { a: .5 }), R(x - b.w * .5, y + b.h * .5, big * .7, big * .7, big * .13, WHITE, { t: .5 + f * .4, a: .38 })); else out.push(null, null);
      for (const p of A.p) {
        if (p.handle) out.push({ ...p, x, y, w: p.w * u, h: p.h * u, r: p.r * u, s: p.s * u, t: -.82 });

        else if (p.sheet) out.push({ ...p, x: W / 2, y: sheetTop + HL * .6, w: W + 2, h: HL * 1.2, r: [min(30, W * .06), min(30, W * .06), 0, 0], s: 0 });
        else out.push({ ...p, x: x + p.x * u, y: y + p.y * u - (p.up || 0) * lift, w: p.w * u, h: p.h * u, r: Array.isArray(p.r) ? p.r.map(n => n * u) : p.r * u, s: (p.s || 0) * u }); }
      return out.map(p => { if (!p) return null; const c = [].concat(p.c), r = Array.isArray(p.r) ? p.r : [p.r, p.r, p.r, p.r], m = min(p.w, p.h) / 2; return { v: [p.x, p.y, p.w, p.h, ...r.map(n => min(n, m)), p.t || 0], m: [...rgb(c[0]), p.a ?? 1, ...rgb(c[1] || c[0]), 0, ...rgb(p.b || WHITE), p.b ? 1 : 0, p.g || 0, p.s || 0, p.ring ? p.ring * frameOf(f).u : p.b ? p.bw : 0] }; }); });
    { const b = box[0], r = wide ? min(b.w * .37, b.h * .4) : min(W * .385, b.h * .44), cx = wide ? b.x + b.w * .3 : W * .345, cy = b.y + (wide ? b.h * .43 : max(r * 1.0, b.h * .42)); const z = box[5], F = frameOf(9), top = F.y - 15.5 * F.u - z.y, q = min(z.w * .25, top * .43), zx = z.x + z.w / 2 - q * .92, zy = z.y + max(q, top * .44);
      icon = [[cx, cy, r, cx + r * 1.52, cy - r * (wide ? .05 : .4), r * .78], [zx, zy, q, zx + q * 1.7, zy, q * .74]].map(([a, b2, r2, c, d, e]) => ({ A: [a, b2, r2], B: [c, d, e] })); }
    stands = ART.map((A, f) => { const { u, x, y, b } = frameOf(f), i = icon[f ? 1 : 0], side = n => wide ? x + n * u : min(x + n * u, W - 40 * u * .385);
      if (f === 0) { const h = min(i.A[2] * 1.58, b.h * .76); return [wide ? i.B[0] : min(i.B[0], W - h * .4), b.y + b.h + (wide ? 0 : 2), h]; }
      if (f < 4) return [x + 38 * u, y - 25 * u, 30 * u]; if (f < 8) return [side(42), y + 53 * u, 36 * u]; // 成分表・カードの角
      if (f === 10) return [x - 36 * u, y + (PH / 2 + 2.5) * u, 29 * u]; if (f === 8) return [x, y + 31 * u, 33 * u]; return [i.B[0] + i.B[2] * .35, y - 14.4 * u, min(i.A[2] * 2, (y - 15 * u - b.y) * .72)]; }); // 札の上に立つ
  };
  const size0 = size; size = force => { if (size0(force) !== false) layers.forEach(l => { if (l) l.fresh = true; }); };
  stage.prepend(canvas); inset(); size(true); document.fonts.ready.then(() => size(true));
  let wait = 0; const again = () => { clearTimeout(wait); wait = setTimeout(() => { inset(); size(); }, 200); }, eye = new ResizeObserver(again);
  new ResizeObserver(() => size()).observe(stage); eye.observe(safe); caps.forEach(c => [...c.children].forEach(e => eye.observe(e))); addEventListener('resize', again);

  // ---------- スクロール ----------
  const D = [.3, .9, 1.5, .8, 1.25, .9, .4], M = [.8, 1.3, .8, .8, .8, .8], TOTAL = [...D, ...M].reduce((a, b) => a + b);
  const progress = () => { let u = clamp(-tour.getBoundingClientRect().top / max(1, tour.offsetHeight - HL)) * TOTAL; for (let i = 0; i <= LAST; i++) { const a = i ? i - .2 : 0, b = i < LAST ? i + .2 : LAST; if (u <= D[i]) return mix(a, b, u / D[i]); u -= D[i]; if (i < LAST) { if (u <= M[i]) return mix(b, i + .8, u / M[i]); u -= M[i]; } } return LAST; };
  const hold = query.has('s') ? clamp(+query.get('s'), 0, LAST) : null, lp = id => clamp((s - P[id] + .2) / .4), third = id => min(2, floor(lp(id) * 3 + .19));
  let s = hold ?? progress(), t0 = performance.now(), lt = 0, seen = 0, ingOn = -1, readOn = -1, grow = hold === null ? 0 : 1, vg = 0, near = 0, far_ = 1, k_ = 0;
  const formOf = n => n === 1 ? 1 + third(1) : n === 3 ? 5 + third(3) : FORMS[n][0], jump = () => hold !== null || seen < 2;
  const fly = { k: 1, open: 1, shot: 52, lens: 1 }, FLY = k => { fly.k = k; fly.open = smooth((k - .6) / .3); fly.shot = mix(-46, 52, smooth((k - .3) / .38)); fly.lens = smooth((k - .56) / .4); };
  const look = { half: 11.5, y: 0, f: 0, ink: 1, wait: 0 }; // 虫めがね
  function layer(l, dt, t) {
    const f = formOf(l.n), J = jump() || l.fresh, live = l.n === 1 || l.n === 3 || l.n === 6 || J, { u, x, y } = frameOf(f), e = J ? 1 : 1 - exp(-dt * 11);
    const G = (k, on, cx, cy) => { const g = groups[k]; g.x = cx; g.y = cy; if (jump()) g.z = +on; else for (let q = 0; q < 4; q++) { g.d += (((on ? 1 : 0) - g.z) * (on ? 190 : 300) - g.d * (on ? 19 : 34)) * dt / 4; g.z += g.d * dt / 4; } g.z = max(0, g.z); };
    if (l.n === 3) for (const n of FORMS[3]) G('o' + n, f === n, x, y - 19 * u); if (l.n === 2) G('rad', s > P[2] - .2, x, y + RY * u); if (l.n === 4) { const g = goals[8].at(-1).v; G('note', s > P[4] - .18, g[0], g[1]); } if (l.n === 6) G('cap', s > P[6] + .04, x + SHUT[0] * u, y + SHUT[1] * u);
    l.items.forEach((p, i) => {
      if (!live && i >= DECO && !p.grp) return; const g = goals[p.only || f][p.at(f)], o = i * 4, V = p.v, m = p.m; if (!g) return;
      for (let j = 0; j < 9; j++) { let goal = g.v[j]; if (i < DECO && j === 8) goal += (s - P[l.n]) * .5 + t * .04; if (l.n === 1 && i === l.items.length - 1 && j < 2) { V[j] = j ? look.hy : look.hx; continue; }
        if (l.n === 3 && i === l.items.length - TAIL + 1 && (j === 0 || j === 2)) { const w = clamp(lp(3) * 3 + .19 - third(3), .04, 1); goal = j ? g.v[2] * w : g.v[0] - g.v[2] * (1 - w) / 2; }
        V[j] += (goal - V[j]) * e; }
      for (let j = 0; j < 15; j++) m[j] += (g.m[j] - m[j]) * e;
      const q = p.grp ? groups[p.grp] : null, z = q ? q.z : 1, [A0, A1, A2, A3, A4, A5] = l.arr;
      A0[o] = q ? q.x + (V[0] - q.x) * z : V[0]; A0[o + 1] = q ? q.y + (V[1] - q.y) * z : V[1]; A0[o + 2] = V[2] * z; A0[o + 3] = V[3] * z; for (let j = 0; j < 4; j++) { A1[o + j] = V[4 + j] * z; A3[o + j] = m[j]; A4[o + j] = m[4 + j]; A5[o + j] = m[8 + j]; } if (l.n === 1) A3[o + 3] *= i < DECO ? smooth((fly.k - .6) / .4) : i === l.items.length - 1 ? smooth(fly.lens * 2) : 1;
      A2[o] = V[8]; A2[o + 1] = m[12]; A2[o + 2] = m[13] * z; A2[o + 3] = m[14]; });
    l.buf.forEach(b => { b.needsUpdate = true; }); l.fresh = false;
    for (const q of tags) { if (q.n !== l.n) continue; const V = l.items[q.i + DECO].v, on = !q.show || q.show(f), a = V[8], g = q.grp ? groups[q.grp] : null, z = g ? g.z : 1; q.a = jump() || !q.show ? +on : clamp(q.a + (on ? 5 : -9) * dt); q.m.visible = q.a > .01 && z > .01; if (!q.m.visible) continue;
      const ty = typeof q.y === 'function' ? q.y(f) : q.y; q.cy = J || q.cy === undefined || q.a < .05 ? ty : q.cy + (ty - q.cy) * (1 - exp(-dt * 12)); const X = q.x * u, Y = q.cy * u, U = q.m.u; let px = V[0] + cos(a) * X - sin(a) * Y, py = V[1] + sin(a) * X + cos(a) * Y; if (g) { px = g.x + (px - g.x) * z; py = g.y + (py - g.y) * z; }
      U.a.value.set(px, py, q.h * u * q.k * z, q.h * u * z); U.rot.value = a; U.alpha.value = q.a * (q.dev ? smooth((fly.shot - q.cy - 1) / 5) : q.shot ? (U.cut.value = (fly.shot + 40) / 84, +(fly.shot < 50)) : q.flash ? .75 * smooth((s - P[6] - .1) / .05) * (1 - smooth((s - P[6] - .17) / .09)) : 1); if (U.alpha.value < .01) q.m.visible = false; }
  }
  // 虫めがね: 次の成分へは丸に縮んで動き、着いたら名前の長さまで伸びる。黄色い印は、スクロールに合わせて左から右へ
  function glass(dt) {
    const J = jump() || !look.f, f = formOf(1), c = goals[f][DECO].v, { u: S } = frameOf(1), BY = 12.4; if (f !== look.f) { look.wait = .2; look.next = f; look.f = f; }
    look.wait -= dt; if (look.next && (J || look.wait <= 0)) { look.show = look.next; look.next = 0; lens.u.map.value = words[look.show].map; look.ink = 0; }
    const A = ART[f], S_ = ART[look.show || f], going = look.next, e = J ? 1 : 1 - exp(-dt * 13); look.half += ((going ? BY : S_.half) - look.half) * e; look.y += (A.rows[A.on] - look.y) * (J ? 1 : 1 - exp(-dt * 10)); look.ink = J ? 1 : clamp(look.ink + (going ? -9 : 5) * dt);
    const sub = clamp(lp(1) * 3 + .19 - third(1)), rd = smooth((sub - .1) / .55), a = c[8], put = (X, Y) => [c[0] + (cos(a) * X - sin(a) * Y) * S, c[1] + (sin(a) * X + cos(a) * Y) * S];
    const m = fly.lens, hx = mix(BY, look.half, smooth((m - .45) / .4)), hy = BY, off = (1 - m) * (1 - m), ly = look.y + off * 46, cx = LEFT - 7 + hx + off * 62, w = words[look.show || f], [x, y] = put(cx, ly), seen_ = smooth(m * 2.4), h = S_.big * 1.3 * S, U = lens.u;
    U.a.value.set(x, y, hx * 2 * S, hy * 2 * S); U.pad.value = hy * 2 * S; U.rot.value = a; U.unit.value = S; U.ink.value = look.ink * smooth((m - .8) / .2); U.alpha.value = seen_; U.read.value = rd; U.word.value.set(h * w.k, h);
    const end = cx + max(0, hx - hy), [ex, ey] = put(end, ly), ha = .82; look.hx = ex + sin(ha) * (hy + 10.4) * S; look.hy = ey + cos(ha) * (hy + 10.4) * S;
    const [qx, qy] = put(end + hy * .68, ly - hy * .68), bz = 10 * S * smooth((m - .75) / .25); badge.u.a.value.set(qx, qy, bz, bz);
  }
  // モノは、場面ごとに1人ずつ。場面と一緒に、窓の中から現れる
  function guests(dt, t) {
    let ex = 0; mono.forEach((m, i) => {
      const seen_ = shown(m.n); m.m.visible = seen_ && m.z > .02; if (!seen_) { m.x = null; return; }
      let [x, y, h] = stands[formOf(m.n)]; if (m.n === 4) { const e = lp(4); x += mix(-36, wide ? 4 : 0, smooth(e)) * frameOf(8).u; ex = smooth((e - .12) / .12) * (1 - smooth((e - .62) / .1)); }
      if (m.x === null || jump()) m.x = x; const hop = m.n === 4 ? min(1, abs(x - m.x) / 14) * abs(sin(t * 9)) * .4 : 0; m.x += (x - m.x) * (1 - exp(-dt * 9)); m.y = y; m.h = h * (m.n === 1 ? smooth((fly.k - .62) / .3) : 1); h = m.h;
      const on = i || grow > .6 ? 1 : 0; if (jump()) m.z = on; else for (let q = 0; q < 4; q++) { m.vz += ((on - m.z) * 220 - m.vz * 16) * dt / 4; m.z += m.vz * dt / 4; }
      const b = sin(t * 2.4) * .01 + clamp(m.vz * .012, -.1, .1), hh = h * m.z * (1 + b), ww = h * m.k * m.z * (1 - b); m.m.u.a.value.set(m.x, y - hh * (.5 - .117) - hop * h * .14, ww, hh); m.m.u.rot.value = sin(t * 1.2) * .01; }); // .117: 足もとをそろえる
    const w = mono[3]; bang.visible = shown(4) && ex > .02; if (bang.visible) { bang.u.alpha.value = ex; const q = w.h * .42 * (.6 + .4 * ex); bang.u.a.value.set(w.x + w.h * .36, w.y - w.h * .86 - sin(t * 5) * 1.5, q, q); }
  }
  const shown = n => n === near || n === far_ && k_ > 0;
  function back(dt, t) {
    const i = min(LAST - 1, floor(s)), f = s - i, k = smooth((f - .2) / .6), I = icon[s > 2.5 ? 1 : 0], U = B, cur = ORDER[i], next = ORDER[i + 1]; near = cur; far_ = next; k_ = k; if (k >= 1) near = next; U.time.value = t;
    ['a', 'b'].forEach((n, j) => BG[i + j].forEach((c, q) => U[n + q].value.set(...rgb(c)))); U.top.value = i === LAST - 1 ? 1 : i ? -1 : 0; // アイコンは、最初の場面と最後の場面だけ
    // 窓が開く場所と形: 緑の丸 → (写真の成分表は、窓を使わずに持ち上がる) → 成分表の四角 → しずくの丸 → 動画の四角 → 太陽の丸
    const F = frameOf(formOf(cur)), sun = cur === 4 ? goals[8][DECO + ART[8].p.findIndex(p => p.sun)].v : null;
    const O = cur === 0 ? [...I.A, 0] : cur === 6 ? [F.x + SHUT[0] * F.u, F.y + SHUT[1] * F.u, 3.5 * F.u, 0] : cur === 1 ? [F.x, F.y + 2 * F.u, 10 * F.u, 1] : cur === 2 ? [F.x, F.y - 47 * F.u, 8.7 * F.u, 0] : cur === 3 ? [F.x, F.y - 19 * F.u, 12 * F.u, 1] : [sun[0], sun[1], sun[2] / 2, 0], sq = O[3], g_ = k ** 1.7, full = max(hypot(O[0], O[1]), hypot(W - O[0], O[1]), hypot(O[0], HL - O[1]), hypot(W - O[0], HL - O[1])) * (sq ? 1.12 : 1.03);
    U.wipe.value.set(O[0], O[1], k > 0 ? mix(O[2], full, g_) : 0, 0); U.wr.value.set(sq ? (1 - k) * .2 : 0, sq ? .24 * (1 - g_) + .01 : 1); U.veil.value = smooth(k / .1);
    // 出ていく場面は少し上へ、入ってくる場面は少し下から。最初と最後の丸と四角は動かさない
    PLACE.forEach((p, n) => { p.side.value = k > 0 && k < 1 ? n === cur ? -1 : n === next ? 1 : 0 : 0; p.tf.value.set(W / 2, H / 2, 1, 0); }); const lift = cur === 6 && k > 0 && k < 1; FLY(lift ? k : 1); PLACE.forEach(p => { p.mv.value.set(0, 0, 0); p.fade.value = 1; });
    if (lift) { // 写真のうしろの色はゆっくり変わり、成分表の札だけが手前に出てくる
      const c = goals[1][DECO].v, A = frameOf(1), F6 = frameOf(10), e = smooth(k / .72), far = smooth(k / .6), px = F6.x + (CUT.x / PX - 50) * F6.u * mix(1, .95, far), py = F6.y + (CUT.y / PX - PH / 2) * F6.u * mix(1, .95, far), z0 = CUT.s / PX * F6.u / (IN * A.u), up = sin(PI * e) * -.02 * H;
      U.wipe.value.set(W / 2, H / 2, max(W, HL) * 2, 0); U.wr.value.set(0, 0); U.veil.value = smooth((k - .12) / .6);
      PLACE[6].side.value = PLACE[1].side.value = 0; PLACE[6].tf.value.set(F6.x, F6.y, mix(1, .95, far), 0); PLACE[6].fade.value = 1 - smooth((k - .22) / .42);
      PLACE[1].tf.value.set(c[0], c[1], mix(z0, 1, e), 0); PLACE[1].mv.value.set((px - c[0]) * (1 - e), (py - c[1]) * (1 - e) + up, (CUT.t - c[8]) * (1 - e)); PLACE[1].fade.value = smooth(k / .05);
    } else if (k > 0 && k < 1) { const e = smooth(k / .9); if (i) PLACE[cur].tf.value.w = -H * .035 * k; if (i < LAST - 1) PLACE[next].tf.value.set(W / 2, H / 2, cur === 3 ? 1 : mix(.93, 1, e), H * .045 * (1 - e)); }
    if (hold !== null) grow = 1; else for (let q = 0; q < 4; q++) { vg += ((1 - grow) * 120 - vg * 14) * dt / 4; grow += vg * dt / 4; } const g = max(0, grow);
    const [ax, ay, r] = I.A, [bx, by, h] = I.B, sway = sin(t * .8) * .02, far = s < 1 ? s * .5 : 0; U.gA.value.set(ax, ay, r * g, 0); const j = smooth((g - .55) / .45); U.gB.value.set(mix(ax, bx, j) + far * r * .2, by + sin(t * 1.1) * 2, h * g, .6 + sway + far + (1 - g) * 2); U.neck.value = r * .3 * j;
    tiny.visible = shown(0); tiny.u.alpha.value = smooth((g - .8) / .2) * .78; tiny.u.a.value.set(ax, ay, r * 2 * g, r * 2 * g); tiny.u.rot.value = -.16 + far * .3;
    free.visible = shown(5); free.u.a.value.set(ax, ay, r * 1.2 * g, r * 1.2 * g / free.k);
  }
  function captions() {
    caps.forEach((c, i) => { const d = s - i, o = 1 - smooth((abs(d) - .2) / .12), on = o > .01; c.style.visibility = on ? 'visible' : 'hidden'; if (on) c.style.opacity = o; });
    stage.classList.toggle('night', s > P[2] - .43 && s < P[2] + .5);
    const g = third(1); if (g !== ingOn) { ingOn = g; ings.forEach((e, j) => e.classList.toggle('on', j === g)); }
    const r = third(3); if (r !== readOn) { readOn = r; reads.forEach((e, j) => e.classList.toggle('on', j === r)); }
  }
  const full0 = dpr, sharp = n => { dpr = n; Udpr.value = n; renderer.setPixelRatio(n); renderer.setSize(W, HL, false); }; let tune = 0, sum = 0, cnt = 0, was = 0, cost = 0;
  function frame() {
    const c0 = performance.now();
    const t = hold === null ? (performance.now() - t0) / 1000 : 3 + seen * .02, dt = min(.05, t - lt); lt = t;
    seen++; if (hold === null && seen > 40 && tune < 9) { sum += dt; if (++cnt === 24) { const avg = sum / cnt; sum = cnt = 0;
      if (tune && avg > was * .88) { sharp(full0); tune = 9; } else if (avg > 1 / 48 && dpr > 1.5) { was = tune ? min(was, avg) : avg; tune++; sharp(max(1.5, dpr - .5)); } else if (tune) tune = 9; } }
    if (hold === null) s += (progress() - s) * (1 - exp(-dt * 9));
    back(dt, t); lens.visible = badge.visible = shown(1); if (shown(1)) glass(dt); else look.f = 0; for (const l of layers) if (l) { l.mesh.visible = shown(l.n); if (l.mesh.visible) layer(l, dt, t); else { for (const q of tags) if (q.n === l.n) q.m.visible = false; l.fresh = true; } } guests(dt, t); captions(); renderer.render(scene, cam); cost += (performance.now() - c0 - cost) * .1;
  }
  // モノやアイコンをさわると、ぷるんと動く
  const poke = e => { const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; mono.forEach(m => { if (m.m.visible && hypot(m.x - x, m.y - m.h * .45 - y) < m.h * .5) m.vz -= 7; }); const g = B.gA.value; if ((shown(0) || shown(5)) && hypot(g.x - x, g.y - y) < g.z * 1.2) vg -= 1.4; };
  stage.addEventListener('pointerdown', poke);
  await renderer.compileAsync(scene, cam); frame(); t0 = performance.now(); lt = 0;
  if (hold === null) new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? frame : null)).observe(tour); else { frame(); frame(); addEventListener('resize', () => requestAnimationFrame(frame)); }
  root.classList.add('ready'); window.planetInfo = () => ({ s, dpr, frame: seen, cost });
}

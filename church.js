// Draws the church with plain WebGL 2: laser points, then the model built from them, then the same view as a photo.
const TEXT = {
  de: {
    title: 'Eine Kirche aus offenen Daten', points: 'Laserpunkte', model: '3D-Modell', compare: 'Mit Foto vergleichen', street: 'Straße', air: 'Luftbild', roof: 'Dach', tower: 'Turm', photo: 'Foto', built: 'Modell',
    label: '3D-Ansicht der Kirche St. Joseph, mit der Maus drehbar',
    s0: ['Was ist das?', `${CHURCH.count.toLocaleString('de')} Messpunkte, mit einem Laser aus dem Flugzeug aufgenommen. Das Land NRW stellt sie frei ins Internet.`],
    s1: ['St. Joseph in Ronsdorf, nachgebaut von einer KI', 'Umriss und Höhen stammen aus den Messpunkten, die Wände aus Fotos im Internet. Ziehen dreht das Modell.'],
    s2: ['Was ist echt?', 'Die KI hat ausgerechnet, wo die Kamera stand, und das Modell von dort gezeichnet. Den Balken verschieben.'],
    noGl: ['Dieser Browser zeigt keine 3D-Grafik', 'Zu sehen ist nur das Foto der Kirche.'],
    credit: 'Modell: Claude Opus 5.6. Messpunkte, Luftbild und Nachbarhäuser: <a href="https://www.opengeodata.nrw.de/" target="_blank" rel="noopener">Geobasis NRW</a>, dl-de/zero-2-0. Foto: <a href="https://commons.wikimedia.org/wiki/File:Wuppertal_Remscheider_Stra%C3%9Fe_2014_051.JPG" target="_blank" rel="noopener">Atamari</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.de" target="_blank" rel="noopener">CC BY-SA 3.0</a>, beschnitten. Verdeckte Stellen und Rückseite sind teilweise geschätzt.',
  },
  en: {
    title: 'A church out of open data', points: 'Laser points', model: '3D model', compare: 'Compare with photo', street: 'Street', air: 'From above', roof: 'Roof', tower: 'Tower', photo: 'Photo', built: 'Model',
    label: '3D view of St. Joseph’s church, drag to turn',
    s0: ['What is this?', `${CHURCH.count.toLocaleString('en')} points measured by a laser on board a plane. The state of North Rhine-Westphalia puts them on the internet for free.`],
    s1: ['St. Joseph in Ronsdorf, rebuilt by an AI', 'Outline and heights come from the laser points, the walls from photos on the internet. Drag to turn the model.'],
    s2: ['Which part is real?', 'The AI worked out where the camera stood and drew the model from there. Move the bar.'],
    noGl: ['This browser cannot show 3D graphics', 'You only see the photo of the church.'],
    credit: 'Model: Claude Opus 5.6. Laser points, aerial picture and neighbouring houses: <a href="https://www.opengeodata.nrw.de/" target="_blank" rel="noopener">Geobasis NRW</a>, dl-de/zero-2-0. Photo: <a href="https://commons.wikimedia.org/wiki/File:Wuppertal_Remscheider_Stra%C3%9Fe_2014_051.JPG" target="_blank" rel="noopener">Atamari</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/deed.en" target="_blank" rel="noopener">CC BY-SA 3.0</a>, cropped. Hidden parts and the back are partly estimated.',
  },
};
for (const t of Object.values(TEXT)) t.hello = t.s0;
const embedded = parent !== window; if (embedded) document.body.classList.add('embedded');
const view = $('view'), canvas = $('gl'), gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
let step = 0, wipe = .5, dirty = true;

// ---------- small matrix kit (column-major) ----------
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], norm = a => { const l = Math.hypot(...a); return a.map(x => x / l); }, crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lookAlong = (p, R, U, f) => new Float32Array([R[0], U[0], -f[0], 0, R[1], U[1], -f[1], 0, R[2], U[2], -f[2], 0, -dot(R, p), -dot(U, p), dot(f, p), 1]);
const frustum = (l, r, b, t, n, f) => new Float32Array([2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]);
const ortho = (s, d) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -1 / d, 0, 0, 0, 0, 1]);

// ---------- shaders ----------
const LIGHT = `
uniform highp sampler2DShadow uSunMap, uSkyMap; uniform mat4 uSunM, uSkyM[16]; uniform vec3 uSunDir, uSkyDir[16];
float sunlight(vec3 p, vec3 n, float soft) {
  float d = dot(n, uSunDir); if (d <= 0.) return 0.;
  vec4 q = uSunM * vec4(p + n * .07, 1.); q.xyz = q.xyz * .5 + .5; if (any(lessThan(q.xy, vec2(.002))) || any(greaterThan(q.xy, vec2(.998)))) return d;
  float s = 0.; for (int i = 0; i < 4; i++) s += texture(uSunMap, vec3(q.xy + (vec2(i & 1, i >> 1) - .5) * soft / 2048., q.z - .0004)); return d * s / 4.;
}
float skylight(vec3 p, vec3 n) {      // how much of the sky this spot can see
  float s = 0., w = 0.;
  for (int i = 0; i < 16; i++) { float d = max(dot(n, uSkyDir[i]), 0.); if (d <= 0.) continue; w += d; vec4 q = uSkyM[i] * vec4(p + n * .22, 1.); q.xyz = q.xyz * .5 + .5; if (any(lessThan(q.xy, vec2(.003))) || any(greaterThan(q.xy, vec2(.997)))) { s += d; continue; }
    s += d * texture(uSkyMap, vec3((q.xy + vec2(i & 3, i >> 2)) / 4., q.z - .0016)); }
  return w > 0. ? s / w : .6;
}
vec3 shade(vec3 base, vec3 p, vec3 n, float soft) {
  float a = skylight(p, n), up = n.z * .5 + .5;
  return base * (vec3(1., .95, .88) * 2.15 * sunlight(p, n, soft) + mix(vec3(.30, .28, .25), vec3(.62, .74, .92), up) * (.12 + .88 * a));
}
vec3 film(vec3 c) { c *= .92; return pow(clamp(c * (1. + c * .12) / (1. + c * .42), 0., 1.), vec3(1. / 2.2)); }
`, NOISE = `
float h1(float x) { return fract(sin(x * 91.17) * 43758.5453); }
float h2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return vn(p) * .5 + vn(p * 2.1 + 7.) * .3 + vn(p * 4.3 + 3.) * .2; }
`, SKY = `vec3 skyColour(vec2 s, float day) { vec3 d = mix(vec3(.085, .12, .17), vec3(.05, .075, .11), s.y); vec3 b = mix(vec3(.84, .90, .95), vec3(.42, .62, .88), smoothstep(.25, 1.05, s.y)); return mix(d, b, day); }`;
const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
const SHADERS = {
  mesh: [`in vec3 aPos; in vec3 aNor; in float aMat; uniform mat4 uM; out vec3 vPos; flat out vec3 vNor; flat out int vMat; out vec3 vSmooth;
void main() { vPos = aPos; vNor = aNor; vSmooth = aNor; vMat = int(aMat + .5); gl_Position = uM * vec4(aPos, 1.); }`,
  `in vec3 vPos; flat in vec3 vNor; in vec3 vSmooth; flat in int vMat; out vec4 o; uniform sampler2D uGround; uniform float uRise, uDay; uniform vec2 uSize; uniform vec3 uEye;
${NOISE}${LIGHT}${SKY}
vec3 lin(float r, float g, float b) { return pow(vec3(r, g, b) / 255., vec3(2.2)); }
float leads(vec2 p, float w) {                         // strips of lead between the panes
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), q = g + vec2(h2(i + g), h2(i + g + 17.)) - f; float d = max(abs(q.x), abs(q.y)); if (d < a) { b = a; a = d; } else b = min(b, d); }
  return 1. - smoothstep(w * .5, w + .03, b - a);
}
void main() {
  if (vPos.z > uRise) discard;
  vec3 n = normalize(vMat == 13 || vMat == 17 ? vSmooth : vNor); float dist = length(uEye - vPos);
  vec2 q = abs(n.z) > .7 ? vPos.xy : vec2(dot(vPos.xy, vec2(-n.y, n.x)), vPos.z); float near = 1. - smoothstep(18., 70., dist), mid = 1. - smoothstep(60., 160., dist), soft = 1.4;
  vec3 c = vec3(.5);
  if (vMat == 4 || vMat == 5) {                        // exposed concrete, cast between boards
    c = lin(148., 142., 133.); vec2 b = vMat == 4 || abs(n.z) > .7 ? q : q.yx;
    float board = floor(b.x / .145); c *= 1. + mid * .07 * (h1(board + floor(b.y / 3.1 + h1(board)) * 7.) - .5) - near * .16 * smoothstep(.40, .5, abs(fract(b.x / .145) - .5));
    c *= .93 + .14 * fbm(vec2(b.x * 1.3, b.y * .16)); c *= .90 + .2 * fbm(q * .45 + 9.);
    c *= 1. - .13 * smoothstep(.55, .85, vn(vec2(q.x * 2.7, q.y * .12))) * step(abs(n.z), .7);
    float g = h2(floor(q * 34.)); c *= 1. + near * (g > .975 ? .75 : (g - .5) * .34);
    if (vMat == 4 && abs(n.z) < .7) c *= 1. - .16 * mid * (1. - smoothstep(0., .03 + dist * .0006, abs(fract(q.y / 3.45 + .22) - .5) * 3.45));
  } else if (vMat == 6) c = lin(176., 176., 170.) * (.9 + .2 * fbm(q * 1.7));
  else if (vMat == 7) c = lin(70., 64., 60.); else if (vMat == 8) c = lin(118., 116., 112.) * (.75 + .5 * fbm(q * .8));
  else if (vMat == 9) { c = lin(92., 97., 103.) * (.86 + .28 * fbm(q * 1.1)); float s = fract(vPos.z / .28); c *= 1. - .22 * near * smoothstep(.86, 1., s); }
  else if (vMat == 10) c = lin(158., 172., 166.); else if (vMat == 11) { c = lin(28., 32., 42.) * (.7 + .9 * h2(floor(q * 3.))); c = mix(c, lin(126., 130., 134.), leads(q * vec2(2.6, 2.6), .07) * (.35 + .65 * mid)); }
  else if (vMat == 12) { vec2 f = abs(fract(q / vec2(.32, .4)) - .5); c = mix(lin(62., 72., 80.), lin(150., 156., 156.), smoothstep(.40, .47, max(f.x, f.y))) * (.8 + .4 * h2(floor(q / vec2(.32, .4)))); }
  else if (vMat == 13) c = lin(58., 66., 62.) * (.7 + .7 * vn(vPos.xz * 9.)); else if (vMat == 14) c = lin(30., 28., 27.); else if (vMat == 15) c = lin(226., 228., 226.);
  else if (vMat == 16) { vec2 f = abs(fract(q / vec2(.35, .3)) - .5); c = lin(52., 50., 50.) * (1. - .5 * smoothstep(.38, .46, max(f.x, f.y))); }
  else if (vMat == 17) { float r = length(vPos.xy); c = pow(texture(uGround, vPos.xy * vec2(.5, -.5) / 58. + .5).rgb, vec3(2.2)); if (n.z < .55) c = mix(c, lin(120., 112., 98.), .6); }
  else if (vMat == 1 || vMat == 3) c = lin(128., 128., 126.) * (.8 + .4 * fbm(q * .7));
  else { c = lin(206., 205., 200.); if (vMat == 2 && vPos.z < 8.9 && vPos.z > 4.6 && vPos.x < 5.) c = lin(84., 88., 96.) * (.75 + .5 * h2(floor(q / vec2(.4, .16))));
    if (vMat == 0 && abs(n.z) < .3 && mid > 0.) { vec2 f = fract(q / vec2(3.1, 2.9)); if (f.x > .3 && f.x < .7 && f.y > .35 && f.y < .78) c = lin(74., 84., 96.); } }
  c = shade(c, vPos, n, soft);
  if (vMat == 11 || vMat == 12) c += vec3(.5, .62, .8) * .10 * pow(1. - abs(dot(n, normalize(uEye - vPos))), 3.);
  c = film(c); vec3 sky = skyColour(gl_FragCoord.xy / uSize, uDay);
  if (vMat < 4 || vMat == 17) c = mix(c, sky, smoothstep(47., 57.8, length(vPos.xy)));
  c = mix(vec3(1., .62, .30), c, smoothstep(0., .55, uRise - vPos.z)); o = vec4(c, 1.); }`],
  dots: [`in vec3 aPos; in vec4 aCol; uniform mat4 uM; uniform float uNearCut, uPix, uRise, uScan, uDay, uTime, uMin; out vec3 vCol; flat out float vLeaf; flat out vec2 vSeed;
${NOISE}${LIGHT}${SKY} uniform vec2 uSize;
void main() {
  gl_Position = uM * vec4(aPos, 1.); int k = int(aCol.a * 255. + .5); bool leaf = k == 2; float s = .17; vLeaf = 0.;
  float t = clamp((aPos.z + 2.) / 34., 0., 1.); vec3 c = mix(mix(vec3(.10, .30, .62), vec3(.22, .62, .95), smoothstep(0., .3, t)), vec3(1., .93, .80), smoothstep(.25, .8, t)); if (k == 0) c *= .62; if (leaf) c *= .8;
  float e = uScan - aPos.x; if (e < 0.) s = 0.; else c = mix(vec3(1., .55, .25), c, smoothstep(0., 7., e)); if (e < 7.) s *= 1.7;
  float below = smoothstep(uRise + .4, uRise - .6, aPos.z);
  if (below > 0.) { if (leaf) { vLeaf = below; float r = h1(aPos.x * 3.1 + aPos.y * 7.7); s = mix(s, .62 + .5 * r * r, below); s *= mix(1., 1. - smoothstep(49., 52., length(aPos.xy)), below); if (uNearCut > 0. && gl_Position.w < uNearCut) s = 0.; vec3 n = normalize(vec3(r - .5, h1(r * 9.) - .5, .95)), b = pow(mix(aCol.rgb, vec3(.27, .36, .14), .6), vec3(2.2)) * (.62 + .6 * r); vec3 l = film(shade(b, aPos + vec3(0, 0, .25), n, 3.)); c = mix(c, l, below); } else s *= 1. - below; }
  vSeed = aPos.xy * 13.7 + aPos.z; vCol = c; gl_PointSize = s <= 0. ? 0. : clamp(s * uPix / gl_Position.w, uMin, 60.); if (s <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
  `in vec3 vCol; flat in float vLeaf; flat in vec2 vSeed; out vec4 o; ${NOISE} void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard;
  float k = vn(p * 3.4 + vSeed), g = vn(p * 7. + vSeed.yx); if (vLeaf > .5 && k * .75 + g * .45 < .30 + r * .42) discard; o = vec4(vCol * (1. + vLeaf * (.75 * (g - .42) - .32 * p.y * (1. - r))), 1.); }`],
  depth: [`in vec3 aPos; uniform mat4 uM; uniform float uSize; void main() { gl_Position = uM * vec4(aPos, 1.); gl_PointSize = uSize; }`, `void main() {}`],
  sky: [`void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., .9999, 1.); }`, `out vec4 o; uniform vec2 uSize; uniform float uDay;
${NOISE}${SKY} void main() { vec2 s = gl_FragCoord.xy / uSize; vec3 c = skyColour(s, uDay); float k = smoothstep(.50, .78, fbm(vec2(s.x * uSize.x / uSize.y * 2.2, s.y * 4.2) + 3.)) * smoothstep(.3, .6, s.y); o = vec4(mix(c, vec3(.97, .98, 1.), k * .8 * uDay), 1.); }`],
};
const P = {};
function program(name) {
  const p = gl.createProgram();
  SHADERS[name].forEach((src, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, HEAD + src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(name + ': ' + gl.getShaderInfoLog(s)); gl.attachShader(p, s); });
  ['aPos', 'aNor', 'aMat', 'aCol'].forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getProgramInfoLog(p));
  P[name] = { p, u: new Proxy({}, { get: (c, k) => c[k] ??= gl.getUniformLocation(p, k) }) };
}

// ---------- shapes ----------
const bytes = s => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }, shorts = s => new Uint16Array(bytes(s).buffer);
const kinds = bytes(CHURCH.kinds), groups = {}; let sunM, skyM = [], sunDir = norm([.50, -.80, .86]), skyDirs = [], groundTexture;
function mesh(name, data) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); }); groups[name] = { vao, count: data.length / 7 };
}
function shapes() {
  mesh('church', buildChurch());
  { const p = shorts(CHURCH.houses), k = kinds, o = new Float32Array(p.length / 3 * 7), g = i => [p[i * 3] / 500 - 60, p[i * 3 + 1] / 500 - 60, p[i * 3 + 2] / 500 - 10];
    for (let t = 0; t < p.length / 9; t++) { const [a, b, c] = [g(t * 3), g(t * 3 + 1), g(t * 3 + 2)], n = norm(crossed(b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])).map((x, i) => x + (i === 2 ? 1e-9 : 0))); [a, b, c].forEach((v, i) => o.set([...v, ...n, k[t * 3]], (t * 3 + i) * 7)); } mesh('houses', o); }
  { const n = CHURCH.n, h = Float32Array.from(shorts(CHURCH.terrain), x => x / 500 - 10), at = (i, j) => h[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))], x = i => i / 2 - CHURCH.rad, o = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (x(i) > 13.5 && x(i) < 18.6 && x(j) > -10.7 && x(j) < 6.4) h[j * n + i] = Math.min(h[j * n + i], .9);   // no soil inside the entrance
    const put = (i, j) => { const a = at(i - 1, j) - at(i + 1, j), b = at(i, j - 1) - at(i, j + 1), l = Math.hypot(a, b, 2); o.push(x(i), x(j), at(i, j), a / l, b / l, 2 / l, 17); };
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) { if (Math.hypot(x(i) + .25, x(j) + .25) > CHURCH.rad) continue; put(i, j); put(i + 1, j); put(i + 1, j + 1); put(i, j); put(i + 1, j + 1); put(i, j + 1); } mesh('ground', new Float32Array(o)); }
  { const s = shorts(CHURCH.points), f = Float32Array.from(s, (x, i) => x / 500 - (i % 3 === 2 ? 10 : 60)), vao = gl.createVertexArray(), c = bytes(CHURCH.colors);
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, c, gl.STATIC_DRAW); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 0, 0); groups.points = { vao, count: f.length / 3 };
    const l = []; for (let i = 0; i < f.length / 3; i++) if (c[i * 4 + 3] === 2) l.push(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
    const v2 = gl.createVertexArray(); gl.bindVertexArray(v2); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); groups.leaves = { vao: v2, count: l.length / 3 }; }
}
function depthMap(size) {
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { t, f };
}
// Light never changes, so all shadows are drawn only once.
function light() {
  const from = (d, s, c) => { const f = d.map(x => -x), R = norm(crossed(f, Math.abs(f[2]) > .95 ? [0, 1, 0] : [0, 0, 1])), U = crossed(R, f); return mul(ortho(s, 90), lookAlong(c, R, U, f)); };
  const cast = (m, x, y, s, dot) => {
    gl.viewport(x, y, s, s); gl.scissor(x, y, s, s); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uM, false, m); gl.uniform1f(P.depth.u.uSize, dot);
    for (const g of ['church', 'houses', 'ground']) { gl.bindVertexArray(groups[g].vao); gl.drawArrays(gl.TRIANGLES, 0, groups[g].count); }
    gl.bindVertexArray(groups.leaves.vao); gl.drawArrays(gl.POINTS, 0, groups.leaves.count);
  };
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST);
  const blank = gl.createTexture(); const sun = depthMap(2048); gl.scissor(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT); sunM = from(sunDir, 50, [4, 0, 6]); cast(sunM, 0, 0, 2048, 11);
  const sky = depthMap(2048); gl.scissor(0, 0, 2048, 2048); gl.clear(gl.DEPTH_BUFFER_BIT);
  for (let i = 0; i < 16; i++) { const z = 1 - (i + .5) / 16 * .93, a = i * 2.39996 + .4, r = Math.sqrt(1 - z * z), d = [r * Math.cos(a), r * Math.sin(a), z]; skyDirs.push(d); skyM.push(from(d, 42, [4, 0, 6])); cast(skyM[i], (i & 3) * 512, (i >> 2) * 512, 512, 4); }
  gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (const n of ['mesh', 'dots']) { const { p, u } = P[n]; gl.useProgram(p); gl.uniform1i(u.uSunMap, 1); gl.uniform1i(u.uSkyMap, 2); gl.uniform1i(u.uGround, 0); gl.uniformMatrix4fv(u.uSunM, false, sunM); gl.uniform3fv(u.uSunDir, sunDir); gl.uniformMatrix4fv(u['uSkyM[0]'], false, skyM.flatMap(m => [...m])); gl.uniform3fv(u['uSkyDir[0]'], skyDirs.flat()); }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sun.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sky.t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([150, 150, 145]));
}

// ---------- camera: circles around a point, or stands exactly where the photographer stood ----------
const VIEWS = { points: [8, 1, 9, -.35, .62, 92], street: [10, 2, 16.5, -.62, .10, 80], air: [7, 0, 6, -1.0, .72, 86], roof: [1, -1, 16, -1.12, .52, 46], tower: [20, 11, 20, -.30, .05, 66] };
let cam = VIEWS.points.slice(), aim = cam.slice(), rise = -5, scan = -60, day = 0, touched = false, sway = 0;
const PHOTO = { at: [38.21276, -24.56439, 1.14221], R: [.546, .8376, .01771], U: [.1575, -.12339, .97978], f: [-.82285, .53217, .19929], px: 1478.80754, w: 1920, h: 1000, cy: 720 };
function camera(w, h) {
  if (step === 2) { const s = .3 / PHOTO.px; return { eye: PHOTO.at, pix: PHOTO.px * w / PHOTO.w, m: mul(frustum(-960 * s, 960 * s, -(PHOTO.h - PHOTO.cy) * s, PHOTO.cy * s, .3, 260), lookAlong(PHOTO.at, PHOTO.R, PHOTO.U, PHOTO.f)) }; }
  const [x, y, z, a, e, d] = cam, b = a + Math.sin(sway) * .28, f = [-Math.cos(b) * Math.cos(e), -Math.sin(b) * Math.cos(e), -Math.sin(e)], R = norm(crossed(f, [0, 0, 1])), U = crossed(R, f), eye = [x - f[0] * d, y - f[1] * d, Math.max(z - f[2] * d, 1.4)];
  const t = .3 * .36 * Math.max(1, 1.5 * h / w); return { eye, pix: h / 2 / (t / .3), m: mul(frustum(-t * w / h, t * w / h, -t, t, .3, 400), lookAlong(eye, R, U, f)) };
}
function layout() {
  const W = view.clientWidth, H = view.clientHeight, r = PHOTO.w / PHOTO.h; let w = W, h = H;
  if (step === 2) { w = Math.min(W, H * r); h = w / r; }
  const l = (W - w) / 2, t = (H - h) / 2, q = Math.min(devicePixelRatio * (embedded ? 1.4 : 1), 1.6);      // the slides enlarge this page
  for (const e of [canvas, $('photo')]) Object.assign(e.style, { left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' });
  if (canvas.width !== Math.round(w * q) || canvas.height !== Math.round(h * q)) { canvas.width = Math.round(w * q); canvas.height = Math.round(h * q); dirty = true; }
  $('photo').style.clipPath = `inset(0 ${(1 - wipe) * 100}% 0 0)`; $('wipe').style.left = l + w * wipe + 'px'; $('tagL').style.left = l + 12 + 'px'; $('tagR').style.right = l + 12 + 'px';
}
function draw(now) {
  const w = canvas.width, h = canvas.height, c = camera(w, h); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.bindVertexArray(groups.church.vao); gl.depthMask(false); gl.useProgram(P.sky.p); gl.uniform2f(P.sky.u.uSize, w, h); gl.uniform1f(P.sky.u.uDay, day); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
  if (rise > -4) { const { p, u } = P.mesh; gl.useProgram(p); gl.uniformMatrix4fv(u.uM, false, c.m); gl.uniform1f(u.uRise, rise); gl.uniform1f(u.uDay, day); gl.uniform2f(u.uSize, w, h); gl.uniform3fv(u.uEye, c.eye);
    for (const g of ['church', 'ground']) { gl.bindVertexArray(groups[g].vao); gl.drawArrays(gl.TRIANGLES, 0, groups[g].count); }
    const l = Math.hypot(c.eye[0], c.eye[1]) || 1; gl.bindVertexArray(groups.houses.vao); for (const [first, n, x, y] of CHURCH.parts) if (step === 2 || kinds[first] > 1 || (x * c.eye[0] + y * c.eye[1]) / l < 24) gl.drawArrays(gl.TRIANGLES, first, n); }
  const { p, u } = P.dots; gl.useProgram(p); gl.uniformMatrix4fv(u.uM, false, c.m); gl.uniform1f(u.uPix, c.pix); gl.uniform1f(u.uNearCut, step === 2 ? 0 : 26); gl.uniform1f(u.uRise, rise); gl.uniform1f(u.uScan, scan); gl.uniform1f(u.uDay, day); gl.uniform1f(u.uMin, Math.max(1.5, h / 500)); gl.uniform2f(u.uSize, w, h);
  gl.bindVertexArray(groups.points.vao); gl.drawArrays(gl.POINTS, 0, groups.points.count);
}
let before = 0, swayLeft = 45, even = false;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min((now - before) / 1000, .1); before = now;
  if (document.hidden || view.clientWidth < 100 || !view.offsetParent) return;      // slide not visible: do nothing
  const goal = step ? 42 : -5, to = (v, g, s) => { const n = calm ? g : Math.abs(g - v) <= s ? g : v + Math.sign(g - v) * s; if (n !== v) dirty = true; return n; };
  scan = to(scan, 66, dt * 34); if (step === 0 || scan > 40) { rise = to(rise, goal, dt * (step ? 9 + Math.max(0, rise) * .35 : 40)); day = to(day, step ? 1 : 0, dt * (step ? .3 : 1.6)); }
  cam = cam.map((v, i) => { const d = aim[i] - v; if (Math.abs(d) < .0008) return aim[i]; dirty = true; return v + d * (calm ? 1 : 1 - Math.exp(-dt * 3.2)); });
  if (!touched && !calm && step < 2 && swayLeft > 0) { sway += dt * .22; swayLeft -= dt; if (even = !even) dirty = true; }        // turns a little by itself at half speed for the graphics chip, then rests
  if (dirty) { dirty = false; draw(now); }
}

// ---------- steps and controls ----------
function look(name) { const v = VIEWS[name]; sway %= 2 * Math.PI; aim = v.slice(); aim[3] += Math.round((cam[3] - v[3]) / (2 * Math.PI)) * 2 * Math.PI; dirty = true; }
function show(n, tell = true) {
  const old = step; step = n; touched = false; swayLeft = 45;
  if (n === 0) { if (old) sway = 0; scan = calm ? 66 : -60; look('points'); } else if (n === 1) look('street'); else { rise = 42; day = 1; scan = 66; wipe = .5; }
  for (const e of ['photo', 'wipe', 'tagL', 'tagR']) $(e).hidden = n !== 2;
  $('views').style.visibility = n === 2 ? 'hidden' : ''; layout(); dirty = true; Page.refresh(); Page.say('s' + n); if (tell && embedded) parent.postMessage({ step: n }, '*');
}
function render() {
  document.querySelectorAll('[data-step]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.step === step)); canvas.setAttribute('aria-label', Page.T().label); $('photo').alt = Page.T().photo; $('tagL').textContent = Page.T().photo; $('tagR').textContent = Page.T().built; $('credit').innerHTML = Page.T().credit;
}
Page.start(TEXT, render);
function begin() {
  if (!gl) throw Error('no WebGL 2');
  Object.keys(SHADERS).forEach(program); shapes(); light();
  const i = new Image(); i.onload = () => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const x = gl.getExtension('EXT_texture_filter_anisotropic'); if (x) gl.texParameterf(gl.TEXTURE_2D, x.TEXTURE_MAX_ANISOTROPY_EXT, 4); dirty = true;
  }; i.src = CHURCH.ground;
  document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => show(+b.dataset.step));
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { if (step === 0) show(1); touched = false; swayLeft = 45; look(b.dataset.view); });
  const held = new Map(); let gap = 0;
  const slide = e => { const r = canvas.getBoundingClientRect(); wipe = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); layout(); };
  view.onpointerdown = e => { view.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; if (step === 2) slide(e); else if (!touched) { cam[3] += Math.sin(sway) * .28; sway = 0; touched = true; aim = cam.slice(); } };
  view.onpointermove = e => {
    const o = held.get(e.pointerId); if (!o) return; if (step === 2) return slide(e);
    const dx = e.clientX - o[0], dy = e.clientY - o[1]; held.set(e.pointerId, [e.clientX, e.clientY]);
    if (held.size === 1) { aim[3] -= dx * .006; aim[4] = Math.max(.02, Math.min(1.5, aim[4] + dy * .005)); }
    else { const [a, b] = [...held.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) aim[5] = Math.max(20, Math.min(130, aim[5] * gap / g)); gap = g; } dirty = true;
  };
  view.onpointerup = view.onpointercancel = e => { held.delete(e.pointerId); gap = 0; };
  view.addEventListener('wheel', e => { if (step === 2) return; e.preventDefault(); aim[5] = Math.max(20, Math.min(130, aim[5] * Math.exp(e.deltaY * .001))); dirty = true; }, { passive: false });
  canvas.addEventListener('keydown', e => { if (step < 2 && '+-'.includes(e.key)) { aim[5] = Math.max(20, Math.min(130, aim[5] * (e.key === '+' ? .85 : 1.18))); dirty = true; } });
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  addEventListener('message', e => { if (e.source === parent && Number.isInteger(e.data?.step)) show(Math.max(0, Math.min(2, e.data.step)), false); });
  new ResizeObserver(() => { if (view.clientWidth) layout(); }).observe(view);
  const wanted = +new URLSearchParams(location.search).get('step') || 0; if (wanted) { scan = 66; rise = 42; day = 1; }
  show(wanted); if (wanted) { const v = new URLSearchParams(location.search).get('view'); if (v in VIEWS) look(v); cam = aim.slice(); if (v) touched = true; } if (embedded) parent.postMessage({ ready: true }, '*'); requestAnimationFrame(frame);
}
try { begin(); } catch (error) { console.error(error); canvas.hidden = true; $('photo').hidden = false; Object.assign($('photo').style, { width: '100%', height: '100%', objectFit: 'contain' }); $('bar').hidden = true; Page.say('noGl'); }

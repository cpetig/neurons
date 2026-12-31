// St. Joseph, Wuppertal-Ronsdorf, as a list of building parts.
// Unit: metres. u runs along the nave towards the street, v across it towards the tower, z is the height above 275 m.
// Outlines and heights come from the laser scan, everything on the walls was read from photos.
const M = { house: 0, houseRoof: 1, hall: 2, hallRoof: 3, concrete: 4, boards: 5, light: 6, metal: 7, felt: 8, slate: 9, flash: 10, glass: 11, blocks: 12, bronze: 13, dark: 14, dome: 15, door: 16, ground: 17 };
function buildChurch() {
  const out = [];                                   // x, y, z, normal, material
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => a.map((x, i) => x - b[i]);
  function tri(a, b, c, mat) { const n = cross(sub(b, a), sub(c, a)), l = Math.hypot(...n); if (l < 1e-9) return; for (const p of [a, b, c]) out.push(...p, n[0] / l, n[1] / l, n[2] / l, mat); }
  const quad = (a, b, c, d, mat) => { tri(a, b, c, mat); tri(a, c, d, mat); };
  // Splits an outline (counter-clockwise) into triangles.
  function flat(poly, z, mat) {
    const P = poly.slice(), X = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    let guard = 0;
    while (P.length > 2 && guard++ < 500) for (let i = 0; i < P.length; i++) {
      const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], t = X(a, b, c);
      if (Math.abs(t) < 1e-9) { P.splice(i, 1); break; }
      if (t < 0 || P.some(q => q !== a && q !== b && q !== c && X(a, b, q) >= 0 && X(b, c, q) >= 0 && X(c, a, q) >= 0)) continue;
      tri([...a, z], [...b, z], [...c, z], mat); P.splice(i, 1); break;
    }
  }
  const walls = (poly, z0, z1, mat, inward) => poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; inward ? quad([...b, z0], [...a, z0], [...a, z1], [...b, z1], mat) : quad([...a, z0], [...b, z0], [...b, z1], [...a, z1], mat); });
  function inset(poly, w) {                         // moves every edge inwards by w (outwards if negative)
    return poly.map((p, i) => {
      const a = poly[(i + poly.length - 1) % poly.length], c = poly[(i + 1) % poly.length], d = (q, r) => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [(r[0] - q[0]) / l, (r[1] - q[1]) / l]; };
      const e = d(a, p), f = d(p, c), n1 = [-e[1], e[0]], n2 = [-f[1], f[0]], k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      return [p[0] + w * (n1[0] + n2[0]) / k, p[1] + w * (n1[1] + n2[1]) / k];
    });
  }
  const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  function box(u0, v0, z0, u1, v1, z1, mat, top = mat) { const p = rect(u0, v0, u1, v1); walls(p, z0, z1, mat); flat(p, z1, top); quad([u0, v1, z0], [u1, v1, z0], [u1, v0, z0], [u0, v0, z0], mat); }
  // A block with a parapet around a lower roof and the dark metal edge on top.
  function block(poly, z0, z1, roof, width, mat, trim = .14, cap = M.concrete, floor = M.felt) {
    walls(poly, z0, z1 - trim, mat);
    const o = inset(poly, -.05), i = inset(poly, .16), r = inset(poly, width);
    walls(o, z1 - trim, z1, M.metal);
    poly.forEach((_, k) => { const n = (k + 1) % poly.length; quad([...poly[k], z1 - trim], [...o[k], z1 - trim], [...o[n], z1 - trim], [...poly[n], z1 - trim], M.metal); quad([...o[k], z1], [...o[n], z1], [...i[n], z1], [...i[k], z1], M.metal); quad([...i[k], z1], [...i[n], z1], [...r[n], z1 - .06], [...r[k], z1 - .06], cap); });
    walls(r, roof, z1 - .06, cap, true); flat(r, roof, floor);
  }
  function lathe(u, v, prof, mat, n = 14) { for (let k = 0; k + 1 < prof.length; k++) for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, p = (r, t, z) => [u + r * Math.cos(t), v + r * Math.sin(t), z]; quad(p(prof[k][0], a, prof[k][1]), p(prof[k][0], b, prof[k][1]), p(prof[k + 1][0], b, prof[k + 1][1]), p(prof[k + 1][0], a, prof[k + 1][1]), mat); } }

  // --- nave: a closed concrete box, three pyramids on its roof
  const nave = rect(-13.75, -9.1, 14.5, 6.1);
  walls(nave, 4, 17.62, M.concrete); const lip = inset(nave, -.06), inner = inset(nave, .16), rim = [[-11.95, -7.2], [12.7, -7.2], [12.7, 4.2], [-11.95, 4.2]];
  walls(lip, 17.62, 17.8, M.metal);
  nave.forEach((_, k) => { const n = (k + 1) % 4; quad([...nave[k], 17.62], [...lip[k], 17.62], [...lip[n], 17.62], [...nave[n], 17.62], M.metal); quad([...lip[k], 17.8], [...lip[n], 17.8], [...inner[n], 17.8], [...inner[k], 17.8], M.metal); quad([...inner[k], 17.8], [...inner[n], 17.8], [...rim[n], 17.7], [...rim[k], 17.7], M.felt); });
  walls(rim, 16.2, 17.7, M.concrete, true); flat(rim, 16.2, M.flash);
  for (const [a, b] of [[-11.7, -4.4], [-3.45, 4.0], [4.95, 12.35]]) {
    const p = rect(a, -6.95, b, 3.95), top = [(a + b) / 2, -1.45, 20.6];
    p.forEach((q, i) => tri([...q, 16.28], [...p[(i + 1) % 4], 16.28], top, M.slate)); walls(p, 16.2, 16.28, M.flash);
    lathe(top[0], top[1], [[.16, 20.4], [.16, 20.72], [0, 20.74]], M.flash, 8);
  }
  for (let i = 0; i < 7; i++) { const v = 3.45 - i * 1.68; box(-13.25, v - .62, 17.7, -12.2, v + .62, 17.98, M.dome); }

  // --- water spouts: a trough on two arms, a light strip above, pipe and joint below
  function spout(at, dir, z, len, pipe, foot) {      // dir: 0 south, 1 north, 2 east, 3 west
    const s = [[0, -1], [0, 1], [1, 0], [-1, 0]][dir], put = (a0, b0, z0, a1, b1, z1, mat) => { // a along the wall, b away from it
      const p = (a, b) => dir < 2 ? [at[0] + a, at[1] + s[1] * b] : [at[0] + s[0] * b, at[1] + a], [q, r] = [p(a0, b0), p(a1, b1)];
      box(Math.min(q[0], r[0]), Math.min(q[1], r[1]), z0, Math.max(q[0], r[0]), Math.max(q[1], r[1]), z1, mat);
    };
    put(-.38, 0, z, .38, len, z + .28, M.light); put(-.38, 0, z + .28, -.2, len, z + .95, M.light); put(.2, 0, z + .28, .38, len, z + .95, M.light); put(-.2, 0, z + .28, .2, len - .22, z + .42, M.dark);
    if (pipe) {
      put(-.26, 0, z + .95, .26, .05, 17.62, M.light);
      put(-.16, 0, foot, .1, .02, z, M.dark); put(-.09, .02, foot, .03, .14, z, M.metal); put(-.98, 0, foot, -.9, .02, 17.62, M.dark); put(-1.08, 0, foot, -1.0, .02, 17.62, M.light);
    } else if (pipe !== null) put(-.26, 0, z + .95, .26, .05, 17.62, M.light);
  }
  for (const u of [-11.9, -3.6, 4.72, 13.05]) { spout([u, -9.1], 0, 15.35, 1.1, true, 7.8); spout([u, 6.1], 1, 15.35, 1.1, true, 8.5); }
  for (const v of [4.3, -7.25]) { spout([14.5, v], 2, 15.35, 1.1, false); spout([-13.75, v], 3, 15.35, 1.1, false); }

  // --- low ring around the nave: west and south
  block([[-19.35, -12], [13.2, -12], [13.2, -8.5], [-13, -8.5], [-13, 6.1], [-19.35, 6.1]], 2.4, 8, 7.75, .35, M.concrete);
  box(-19.4, 6.1, 3.5, -18, 7.3, 8.1, M.concrete); box(-21.2, -3.1, 3.5, -19.35, -.9, 6.9, M.concrete, M.felt);
  for (const v of [4, 1, -5.95, -9.9]) box(-16.9, v - .75, 7.75, -15.4, v + .75, 8.2, M.dome); lathe(-16.2, -1.7, [[.62, 7.75], [.62, 8.1], [.4, 8.3], [0, 8.36]], M.dome); box(-11.3, -11.4, 7.75, -10.2, -10.5, 8.15, M.dome);
  box(8.1, -10.4, 7.75, 9.05, -9.1, 8.7, M.metal);
  // ribbon windows, porches and drain on the south side
  box(1.2, -12.06, 6.55, 8.2, -11.9, 7.25, M.glass); box(-9.5, -12.06, 6.55, -4.2, -11.9, 7.25, M.glass);
  box(-3.4, -13.3, 3.4, -.1, -11.9, 6.75, M.concrete, M.felt); box(-3.5, -13.4, 6.75, 0, -11.9, 6.95, M.metal, M.felt);
  box(8.5, -14.2, 6.45, 11.1, -11.95, 6.85, M.boards, M.felt); box(8.5, -14.2, 3.4, 8.8, -11.95, 6.45, M.concrete); box(10.8, -14.2, 3.4, 11.1, -13.2, 6.45, M.concrete); box(8.8, -12.12, 4.3, 10.8, -11.95, 6.45, M.door);
  box(11.55, -12.03, 2.6, 11.63, -11.95, 7.86, M.dark); box(12.05, -12.02, 2.6, 12.13, -11.95, 7.86, M.dark);
  // glass strip in the corner beside the statue, with its spout
  box(13.2, -11.85, 3.3, 13.28, -10.8, 6.55, M.glass); box(13.2, -12, 6.55, 14.3, -10.95, 7.5, M.light); box(13.2, -12.02, 2.4, 13.26, -11.85, 7.86, M.concrete);

  // --- entrance block and the stepped north side
  const front = [[9, -10.75], [17.3, -10.75], [17.3, 6.3], [16.9, 6.3], [16.9, 8.75], [15.95, 8.75], [15.95, 11], [15, 11], [15, 13.45], [8.4, 12.35], [-8, 10.25], [-8, 10.85], [-14.3, 10.05], [-14.3, 5], [9, 5]];
  walls(front, .5, 8.6, M.concrete);
  const edge = [[9, -10.75], [18.1, -10.75], [18.1, 6.45], [16.9, 6.45], ...front.slice(4)];
  block(edge, 8.55, 8.78, 8.5, .45, M.boards, .16);
  box(17.2, -10.75, 7.22, 18.1, 6.45, 8.62, M.boards); box(17.2, 1.5, 3.3, 18.1, 6.45, 7.22, M.boards);
  box(17.2, -10.75, 3.3, 18.17, 1.5, 6.65, M.concrete); box(17.2, -4.4, 6.65, 18.17, 1.5, 7.2, M.concrete); box(17.2, 1.5, 3.3, 18.14, 1.56, 7.2, M.dark);
  box(17.0, -10.55, 6.65, 17.72, -4.4, 7.22, M.glass);
  // the window slot turns the corner and ends in an upright notch
  box(9, -10.8, 3.3, 16.6, -10.6, 8.62, M.concrete); box(16.6, -10.78, 3.3, 17.3, -10.6, 6.65, M.concrete); box(16.85, -10.78, 7.22, 17.3, -10.6, 8.62, M.boards); box(16.58, -10.62, 6.6, 17.3, -10.5, 8.1, M.dark); box(16.6, -10.78, 7.95, 16.9, -10.6, 8.62, M.concrete);
  spout([18.1, -8.4], 2, 7.62, .95, null); box(18.1, -8.55, 7.22, 18.13, -8.25, 7.62, M.light);
  // ground floor below: glass bricks, canopy, door, piers
  box(17.3, -9.9, 2.45, 17.42, 3.2, 3.3, M.blocks); box(17.3, -10.75, .5, 18.75, -10.05, 3.35, M.concrete); box(17.3, -10.05, .5, 17.6, -3.6, 2.45, M.concrete);
  box(17.3, -3.6, 2.35, 19, 3.8, 2.6, M.boards); box(17.3, -3.6, .5, 17.7, -.6, 2.35, M.concrete); box(17.3, -.6, .5, 17.9, .9, 2.35, M.concrete); box(17.3, 1, .9, 17.42, 3.1, 2.35, M.door); box(17.3, 3.2, .5, 18.6, 3.8, 2.9, M.concrete); box(17.3, 4.1, 2.2, 17.4, 6.2, 2.7, M.glass);
  // leaded glass between the steps
  for (const [u, v] of [[17.1, 6.3], [15.95, 8.75], [15, 11]]) { box(u + .08, v, 3.4, u + .82, v + .07, 8.2, M.glass); box(u + .82, v - .02, 2.5, u + (u > 17 ? 1 : .95), v + .32, 8.62, M.concrete); }
  box(8.3, 12, 3.6, 10.9, 14.8, 6.6, M.concrete, M.felt); box(8.2, 12, 6.6, 11, 14.9, 6.85, M.boards, M.felt); lathe(-10, 8, [[.75, 8.5], [.75, 8.85], [.45, 9.1], [0, 9.2]], M.dome);

  // --- Saint Joseph, bronze, on his bracket at the corner
  { const u = 18.15, v = -11.0;
    box(17.85, -11.25, 3.6, 18.4, -10.75, 3.95, M.boards);
    lathe(u, v, [[.2, 3.95], [.22, 4.3], [.2, 4.7], [.25, 5.15], [.27, 5.4], [.12, 5.55], [.07, 5.6], [.12, 5.68], [.13, 5.78], [.08, 5.9], [0, 5.93]], M.bronze, 12);
    lathe(u, v, [[.24, 5.84], [.26, 5.86], [0, 5.89]], M.bronze, 16); lathe(u - .12, v - .36, [[.02, 3.95], [.02, 5.72], [.06, 5.74], [.06, 5.84], [0, 5.88]], M.bronze, 6); box(u - .18, v - .38, 5.15, u - .04, v - .1, 5.3, M.bronze); box(u + .02, v + .12, 4.95, u + .16, v + .34, 5.08, M.bronze); }

  // --- bell tower: two pairs of slabs pushed past each other
  const slab = (u0, v0, u1, v1, z) => box(u0, v0, .2, u1, v1, z, M.concrete);
  box(22.9, 13.9, .3, 26.2, 17.35, 31.55, M.dark); box(23.12, 14.2, 31.5, 26.05, 17.2, 31.9, M.felt);
  slab(21.8, 17.27, 25.55, 18.02, 39.75); slab(21.5, 16.3, 22.15, 18.02, 39.75);
  slab(22.4, 12.75, 23.02, 17.05, 36.85); slab(22.4, 12.65, 23.65, 13.3, 36.85);
  slab(23.95, 13.42, 27.5, 14.08, 37.8); slab(26.85, 13.42, 27.55, 15.05, 37.8);
  slab(26.1, 15.2, 26.85, 18.65, 31.8); slab(25.65, 17.95, 26.85, 18.65, 31.8);
  for (const z of [6, 12, 18, 24]) { box(22.95, 16.4, z, 26.2, 17.45, z + .3, M.concrete); }
  box(24, 10.6, 3.85, 26.6, 13.45, 4.15, M.boards, M.felt); box(24.1, 10.75, .4, 24.25, 10.9, 3.85, M.metal); for (let i = 0; i < 12; i++) box(24.3 + i * .19, 10.8, .4, 24.33 + i * .19, 10.83, 3.3, M.metal);
  box(19.3, 17.75, 6.6, 25.6, 20.25, 7.05, M.boards, M.felt); box(19.3, 19.95, 2, 25.6, 20.25, 6.6, M.concrete); box(19.3, 17.75, 2, 19.6, 20, 6.6, M.concrete); box(22.3, 18, 2, 22.55, 20, 6.6, M.concrete);

  // --- stairs and walls towards the street
  for (let i = 0; i < 10; i++) box(13.7 + i * .33, -18.1, 1, 14.03 + i * .33, -16, 4.35 - i * .17, M.light);
  box(17, -13.35, .6, 20, -13.05, 3.0, M.concrete); box(19.75, -21.3, .6, 20, -13.05, 3.0, M.concrete); box(12.2, -15.9, 1, 17, -15.65, 4.75, M.concrete); box(13.6, -18.35, 1, 17, -18.1, 3.9, M.concrete);
  box(26.75, -24.5, -.5, 27, -5.2, 1.15, M.concrete); box(26.75, -.8, -.5, 27, 12.4, 1.15, M.concrete);
  for (let i = 0; i < 4; i++) box(25.2 + i * .45, -5, -.4, 25.65 + i * .45, -1, .92 - i * .15, M.light);
  // the glazed front of the parish hall stands on posts
  box(15.7, -34.3, 3.3, 19, -27.4, 3.7, M.hall); box(15.7, -34.3, 6.1, 19.05, -27.35, 6.75, M.dome, M.felt); box(15.7, -34.2, 3.7, 18.9, -27.5, 6.1, M.blocks);
  for (const v of [-34.2, -32, -29.8, -27.6]) box(18.8, v, 3.7, 18.98, v + .18, 6.1, M.dome); for (const v of [-34, -27.8]) box(18.6, v, -.4, 18.85, v + .25, 3.3, M.dome); box(16, -27.55, 3.7, 19, -27.4, 6.1, M.blocks);
  return new Float32Array(out);
}

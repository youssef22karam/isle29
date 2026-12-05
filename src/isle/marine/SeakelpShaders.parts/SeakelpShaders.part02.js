    gloss = .9; bump = .3;
  } else if (mat == 3) {
    alb = mix(vec3f(.13, .085, .05), vec3f(.36, .25, .14), Wd.b) * (.6 + .5 * B.h);
    let pk = fract(atan2(i.op.z, 2. - i.op.y) * 7.);
    alb *= .35 + .65 * ss(0., .12, min(pk, 1. - pk));
    alb = mix(alb, vec3f(.08, .22, .16), ss(.5, .7, A.c) * .6);
    gloss = .2; bump = .7;
  } else if (mat == 4) {
    let hue = fract(sd * 7.31);
    alb = mix(vec3f(.60, .17, .08), vec3f(.64, .35, .10), fract(hue * 3.));
    if (hue > .75) { alb = vec3f(.44, .18, .42); }
    alb *= (.45 + .75 * B.h) * (.7 + .3 * C.h);
    vao = i.ao * i.ao; gloss = .2; bump = 1.4; flu = .55;
  } else {
    let hue = fract(sd * 5.73);
    alb = mix(vec3f(.80, .08, .10), vec3f(.90, .22, .40), fract(hue * 4.));
    if (hue > .7) { alb = vec3f(.88, .42, .10); }
    if (hue > .9) { alb = vec3f(.55, .22, .75); }
    alb *= (.4 + .8 * B.h) * (.5 + .9 * i.ao * i.ao);
    alb = mix(alb, vec3f(1., .75, .6), ss(.8, 1., i.ao) * .35);
    emi = alb * .015 * g.mis.y; flu = .75; gloss = .25; bump = 1.5;
  }
  let rip = select(0., flt * gm.a * cos((i.vw.x * .8 + i.vw.z * .35) * 5. + A.c * 9.) * .65, mat == 0);
  let N = normalize(qrot(i.q, normalize(on + (A.n * .85 + B.n * .65 + C.n * .45 * ss(60., 12., dist) + F.n * .5 * fk) * bump + vec3f(.8, sgro, .35) * vec3f(rip, 1., rip))));
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let v1 = vol(i.wp + n0 * 1.5, i.vw + n0 * 1.5); ${ LV > 1 ? 'let v2 = v1;' : 'let v2 = vol(i.wp + n0 * 4.5, i.vw + n0 * 4.5);' }
  let ao = (sat((v1.r - .35) * 2.2) * .55 + sat((v2.r - .35) * 1.8) * .45) * vao * ss(.12, .6, hgt);
  let z = gm.b;
  let E = sunE(i.vw.y, z) * shadow9(i.wp + n0 * .35);
  let ndl = sat(dot(N, L));
  let am = (amb(i.vw, N, v1.g, z) + side(i.vw, N, sat((v2.r - .35) * 1.8), z)) * ao;
  let dl = E * ndl * (.10 + mix(vec3f(.33), ca, ss(.1, .45, dot(n0, L))) * 2.5);
  var c = alb * (dl + am) + emi + alb * flu * dot(dl + am, vec3f(.1, .5, .5));
  let H = normalize(V + L);
  c += E * (.25 + ca) * pow(sat(dot(N, H)), mix(10., 70., gloss)) * gloss * ndl * 1.8;
  ${ LV > 1 ? '' : 'c += (amb(i.vw, reflect(-V, N), v1.g, z) + side(i.vw, reflect(-V, N), sat((v2.r - .35) * 1.8), z)) * ao * (.08 + gloss) * .6 * pow(1. - sat(dot(N, V)), 2.5);' }
  return fin(fog(c, i.wp, z));
}
`;

	// ---------------------------------------------------------------- leaves (kelp, grasses, ground cover, glints) & kelp imposters
	const W_LEAF = S_B + /* wgsl */`
override ROWS: f32 = 7.;
override FAR: f32 = 150.;
// Distance LOD of the kelp columns: past XF metres (x det) each column becomes one 8-tri cross-plane imposter
// (vsImp / fsImp) while its leaves dissolve one by one across [XF - XB, XF + XB]. XF = 0: no hand-over.
override XF: f32 = 0.;
override XB: f32 = 6.;
struct LI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct LO {
  @builtin(position) cp: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) uv: vec2f,
  @location(3) @interpolate(flat) col: vec3f,
  @location(4) @interpolate(flat) pr: vec4f,
  @location(5) @interpolate(flat) sd: vec2f,
  @location(6) @interpolate(flat) spc: vec3f,
  @location(7) vw: vec3f,
  @location(8) zv: vec3f,
};
fn sway(p: vec2f, h: f32, t: f32) -> vec2f {
  let ph = dot(p, vec2f(.031, .017));
  let a = .024 * pow(max(h, 0.), 1.25);
  return a * (vec2f(sin(t * .5 + ph + h * .09), cos(t * .37 + ph * 1.3 + h * .07)) + .35 * vec2f(sin(t * 1.3 + ph * 3. + h * .3), cos(t * 1.1 + ph * 2. + h * .23)));
}
fn shape2(v: f32) -> f32 { return sin(3.14159 * sat(v)); }
fn pal(h: f32) -> vec3f {
  if (h < .3) { return vec3f(1., .62, .08); }
  if (h < .6) { return vec3f(.12, 1., .22); }
  if (h < .8) { return vec3f(.2, .85, 1.); }
  return vec3f(1., .3, .8);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, i: LI) -> LO {
  var o: LO;
  let u = f32(vi & 1u) * 2. - 1.; let v = sin(f32(vi >> 1u) / (ROWS - 1.) * 1.5708);
  let tyR = i32(i.c.x * 255. + .5); let ty = tyR & 15; let s1 = i.c.y; let s2 = i.c.z;
  let t = g.cam.w;
  let len = i.a.w; let hA = i.b.w;
  let localAnchor = i.a.xyz + vec3f(chU.x, 0., chU.y);
  // column leaves (type + 16) dissolve one by one into the column's cross-plane imposter across XF +- XB
  if (tyR >= 16 && XF > 0. && g.res.x > 0.) {
    let kx = ss((XF - XB) * g.mis.z, (XF + XB) * g.mis.z, distance(localAnchor.xz, g.cam.xz));
    if (hs(s1 * 57.31 + s2 * 23.93 + i.b.x * 3.7) < kx) { o.cp = vec4f(0., 0., -2., 1.); return o; }
  }
  let virtXZ = i.a.xz + chU.zw;
  let cy = cos(i.b.x); let sy = sin(i.b.x); let ct = cos(i.b.y); let st = sin(i.b.y);
  let d = vec3f(st * cy, ct, st * sy); let pe = vec3f(ct * cy, -st, ct * sy); let sd = vec3f(-sy, 0., cy);
  var col = vec3f(0.); var pr = vec4f(0.); var spc = vec3f(0.); var shp = vec2f(.75, .7); var wav = 1.; var fls = 1.;
  let hsel = hs(s1 * 13.7 + s2 * 71.3);
  switch ty {
    case 0 { col = mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), s1); col = mix(col, vec3f(.25, .17, .025), step(.72, s2)); pr = vec4f(.24, .9, 0., 0.); spc = pal(hsel * .72); shp = vec2f(.5, .32); wav = 1.9; }
    case 1 { col = vec3f(.10, .11, .035); pr = vec4f(0., .2, 0., 0.); shp = vec2f(.05, .1); wav = .3; fls = .3; }
    case 2 { col = mix(vec3f(.05, .20, .16), vec3f(.12, .26, .22), s1); col = mix(col, vec3f(.30, .14, .24), step(.85, s2)); pr = vec4f(.05, 1.0, .25, 0.); spc = vec3f(.6, 1., .9); shp = vec2f(.45, .35); wav = 2.2; }
    case 3 { col = mix(vec3f(.02, .05, .065), vec3f(.05, .03, .08), s1); col = mix(col, vec3f(.09, .03, .09), step(.8, s2)); pr = vec4f(.2, .85, .55, .03); spc = mix(vec3f(.5, .35, 1.), vec3f(.2, 1., .7), step(.6, hsel)); shp = vec2f(.7, .6); wav = 2.4; }
    case 4 { col = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), s1); pr = vec4f(.2, 1., .1, 0.); spc = vec3f(1., .85, .5); shp = vec2f(.5, .4); wav = 1.8; }
    case 5 { col = mix(vec3f(.85, .05, .40), vec3f(.60, .10, .80), step(.7, s1)); col = mix(col, vec3f(.95, .25, .55), step(.75, s2)); pr = vec4f(.22, .8, 0., .30); spc = vec3f(1., .35, .8); shp = vec2f(.6, .6); fls = 2.; }
    case 6 { col = mix(vec3f(.80, .16, .16), vec3f(.92, .36, .42), s1); pr = vec4f(.06, 1., 0., .10); spc = vec3f(1., .5, .5); shp = vec2f(.4, .3); wav = 2.; }
    default { col = mix(vec3f(.05, .40, .36), vec3f(.10, .52, .58), s1); pr = vec4f(.1, .9, .2, .04); spc = vec3f(.3, 1., .9); shp = vec2f(.6, .5); }
  }
  pr.x = step(hs(s1 * 91.7 + s2 * 37.1 + i.b.x), pr.x);
  let k = (i.c.w - .3) * 2.0 + sin(t * (.8 + s1) * fls + s2 * 40. + hA * .25) * .10 * fls;
  let wph = v * (3. + 5. * s2) + s1 * 30. + t * 1.1;
  let wv = sin(wph) * .12 * wav;
  let kq = k * 1.7; let ka = select(kq, .06, abs(kq) < .06);
  let sK = sin(ka * v); let cK = cos(ka * v);
  let c = localAnchor + len * (d * (sK / ka) + pe * ((1. - cK) / ka + wv * v));
  let sl = sK + wv + cos(wph) * .10 * wav * v * (3. + 5. * s2);
  let N = normalize(pe * cK - d * sl); let T0 = normalize(d * cK + pe * sl);
  let tw = (s1 - .5) * 2.4 * v + sin(t * .9 + s2 * 20.) * .25 * v;
  let S = sd * cos(tw) + N * sin(tw); let N2 = N * cos(tw) - sd * sin(tw);
  let shape = pow(max(sin(3.14159 * pow(v, shp.x)), 0.), shp.y);
  let shp_ = g.res.x == 0.;
  let cd = distance(localAnchor, g.cam.xyz); let far = FAR * g.mis.z;
  let nearK = select(1. - ss(26., 40., cd), 0., shp_);
  let farK = select((1. - ss(far * .8, far, cd)) * ss(.6, 2.2, distance(c, g.cam.xyz)) * ss(len * 1.1 + .5, len * 2.2 + 1.2, distance(localAnchor + d * (len * .5), g.cam.xyz)), 1., shp_);
  let ruf = sin(v * 10. + s2 * 30. + t * .6) * i.b.z * .36 * u * shape2(v) * nearK;
  var p = c + S * (u * farK * select(i.b.z * .5 * shape, select(max(i.b.z * .5, .09) * shape, 0., ty == 1), shp_));
  p += N2 * ruf;
  let sw = sway(virtXZ, hA + (p.y - localAnchor.y), t);
  p.x += sw.x; p.z += sw.y;
  // the crowns ride the sea's own waves, and stay under them (seaOrbit)
  p = seaOrbit(p, p + vec3f(chU.z - chU.x, 0., chU.w - chU.y));
  o.cp = g.vp * vec4f(p, 1.);
  o.wp = p;
  o.vw = p + vec3f(chU.z - chU.x, 0., chU.w - chU.y);
  let vo = vol(p + vec3f(0., .8, 0.), o.vw + vec3f(0., .8, 0.));
  o.zv = vec3f(zone(vec3f(virtXZ.x, p.y, virtXZ.y)), vo.x, vo.y);
  o.n = normalize(N2 + S * u * .55 - T0 * cos(v * 10. + s2 * 30. + t * .6) * u * .7 * nearK);
  o.uv = vec2f(u, v);
  o.col = col; o.pr = pr; o.sd = vec2f(s1, s2); o.spc = spc;
  return o;
}
struct GO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f };
@vertex fn vsGl(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO {
  var o: GO; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let t = g.cam.w;
  let virtXZ = a.xz + chU.zw;
  var p = a.xyz + vec3f(chU.x, 0., chU.y);
  let sw = sway(virtXZ, a.w, t); p.x += sw.x; p.z += sw.y;
  p += .1 * vec3f(sin(t * .7 + b.x * 50.), sin(t * .9 + b.x * 70.), cos(t * .8 + b.x * 90.));
  // (a glint rides with the leaf it sits on; whether it grew too near the surface is asked of where it grew)
  let nearTop = p.y > g.mis.w - .2;
  p = seaOrbit(p, p + vec3f(chU.z - chU.x, 0., chU.w - chU.y));
  let d = length(p - g.cam.xyz);
  let gFar = 76. * g.mis.z;
  if (d > gFar || dot(p - g.cam.xyz, g.fwd.xyz) < -1. || nearTop) { o.cp = vec4f(0., 0., -2., 1.); return o; }
  let tw = pow(.5 + .5 * sin(t * (.35 + .9 * hs(b.x)) + b.x * 100.), 4.);
  let sz = min(max(b.z, d * .0026), d * .0045);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q;
  let vp = p + vec3f(chU.z - chU.x, 0., chU.w - chU.y);
  let z = zone(vp);
  let lit = .3 + 1.8 * shadow1(p) * sunE(vp.y, z).g;
  let e = b.z / sz;
  o.col = pal(b.y) * (.12 + tw * 1.7) * lit * e * e * ss(gFar, gFar * .38, d) * ss(.4, 1.5, d) * 14. * murkT(d);
  return o;
}
@fragment fn fsGl(i: GO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv);
  return vec4f(min(i.col * exp(-r * 7.) * (1. - ss(.7, 1., r)), vec3f(10.)), 0.);
}
@fragment fn fs(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus2(i.vw, dist);
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(g.cam.xyz - i.wp); let L = g.sun.xyz;
  let z = i.zv.x;
  let lt = textureSample(tD, sR, vec2f(i.uv.x * .13 + i.sd.x * 3.7, i.uv.y * .8 + i.sd.y * 5.3));
  let vv = vec4f(i.zv.y, i.zv.z, 0., 1.);
  let E = sunE(i.vw.y, z) * shadow1(i.wp + L * .3);
  let ndl = dot(n, L);
  var alb = i.col * (.72 + .28 * ss(0., .25, abs(i.uv.x))) * mix(.5, 1.12, i.uv.y) * (1. - .45 * ss(30., 8., dist) * ss(.6, 1., sin(i.uv.y * 40. - abs(i.uv.x) * 7. + i.sd.x * 40.))) * (.58 + .42 * ss(0., .13, abs(i.uv.x))) * (.5 + 1.0 * lt.b) * (.65 + .7 * lt.a);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd.x * .22 + i.uv.y * .5 + .55));
  alb = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), i.pr.z * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * i.pr.y;
  let trc = alb * mix(vec3f(1.), vec3f(1.5, 1.4, .75), sat(i.pr.y) * (1. - i.pr.z));
  let aov = sat((vv.r - .35) * 2.2) * mix(.45, 1., i.uv.y);
  let am = (amb(i.vw, n, vv.g, z) + amb(i.vw, -n, vv.g, z) * i.pr.y * .55 * vec3f(1.1, 1.15, .7) + side(i.vw, n, sat((vv.r - .35) * 1.8), z) * .6) * (.35 + .65 * aov);
  var c = E * (.06 + ca * 1.5) * (alb * max(ndl, 0.) + trc * tr) + alb * am;
  let H = normalize(V + L);
  c += E * (pow(sat(dot(n, H)), 40.) * (.45 + ir * i.pr.z * 2.) + pow(sat(dot(n, H)), 9.) * .07) + am * ir * i.pr.z * pow(1. - ndv, 3.) * 1.5;
  c += E * trc * i.pr.y * pow(sat(dot(-V, L)), 3.) * 1.2;
  c += alb * i.pr.w * (.5 + 3. * dot(am + E * .3, vec3f(.1, .5, .5)));
  let tw = pow(.5 + .5 * sin(g.cam.w * (.5 + i.sd.y * 1.4) + i.sd.x * 90.), 5.);
  let m = ss(.2, .0, abs(i.uv.y - (.35 + .45 * i.sd.y))) * (1. - i.uv.x * i.uv.x);
  let lit = .35 + E.g * 1.2;
  c += i.spc * i.pr.x * (.1 + tw) * m * lit * .6;
  return fin(fog(c, i.wp, z));
}

// ---- kelp-column imposters: two vertical crossed planes, two segments each (8 tris total per column)
// swaying and leaning with the exact same math as the 3D leaves they replace, fading into the directional murk.
struct IO {
  @builtin(position) cp: vec4f,
  @location(0) wp: vec3f,
  @location(1) pl: vec2f,
  @location(2) @interpolate(flat) prm: vec4f,
  @location(3) @interpolate(flat) kd: vec4f,
  @location(4) @interpolate(flat) n: vec3f,
  @location(5) vw: vec3f,
  @location(6) zv: vec3f,
};
@vertex fn vsImp(@builtin(vertex_index) vi: u32, i: LI) -> IO {
  var o: IO;
  let plane = f32(vi / 12u);
  let lv = vi % 12u; let seg = lv / 6u; let cn = lv % 6u;
  let cu = select(0., 1., cn == 1u || cn == 2u || cn == 4u);
  let cr = select(0., 1., cn == 2u || cn == 4u || cn == 5u);
  let v = (f32(seg) + cr) * .5;
  let H = i.a.w; let ph = i.b.x; let sr = i.b.y; let la = i.b.z; let lm = i.b.w;
  let kind = i.c.x * 255.; let full = i.c.y * 1.4; let rs = i.c.z; let sc = i.c.w * 1.4;
  let t = g.cam.w;
  let root = i.a.xyz + vec3f(chU.x, 0., chU.y);
  let virtXZ = i.a.xz + chU.zw;
  let dh = distance(root.xz, g.cam.xz);
  let far = FAR * g.mis.z;
  let fade = ss((XF - XB) * g.mis.z, (XF + XB) * g.mis.z, dh) * (1. - ss(far * .82, far, dh));
  if (fade <= .002) { o.cp = vec4f(0., 0., -2., 1.); return o; }
  let a = ph + plane * 1.5708;
  let rgt = vec3f(cos(a), 0., sin(a));
  let wl = sc * .78 + .25;
  let W = sr + wl + .12;
  let h = v * H;
  let x = (cu * 2. - 1.) * W;
  var p = root + rgt * x + vec3f(0., h, 0.);
  let ln = lm * h * h / max(H, .1);
  p.x += cos(la) * ln; p.z += sin(la) * ln;
  let sw = sway(virtXZ, h, t);
  p.x += sw.x; p.z += sw.y;
  p = seaOrbit(p, p + vec3f(chU.z - chU.x, 0., chU.w - chU.y));
  o.cp = g.vp * vec4f(p, 1.);
  o.wp = p;
  o.vw = p + vec3f(chU.z - chU.x, 0., chU.w - chU.y);
  let vo = vol(p + vec3f(0., .8, 0.), o.vw + vec3f(0., .8, 0.));
  o.zv = vec3f(zone(vec3f(virtXZ.x, p.y, virtXZ.y)), vo.x, vo.y);
  o.pl = vec2f(x, h);
  o.prm = vec4f(H, sr, wl, full);
  o.kd = vec4f(kind, rs, fade, plane);
  o.n = vec3f(-sin(a), 0., cos(a));
  return o;
}
fn bay4(p: vec2f) -> f32 {
  let q = vec2u(p);
  let x0 = q.x & 1u; let x1 = (q.x >> 1u) & 1u; let y0 = q.y & 1u; let y1 = (q.y >> 1u) & 1u;
  return (f32(((x0 ^ y0) << 3u) | (y0 << 2u) | ((x1 ^ y1) << 1u) | y1) + .5) / 16.;
}
@fragment fn fsImp(i: IO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let H = i.prm.x; let sr = i.prm.y; let wl = i.prm.z; let full = i.prm.w;
  let kind = i32(i.kd.x + .5); let rs = i.kd.y; let pln = i.kd.w;
  let x = i.pl.x; let h = i.pl.y; let tN = sat(h / max(H, .1));
  let ax = abs(x); let sd = select(-1., 1., x >= 0.);
  let core = sr * (1. - .6 * tN);
  var strand = false;
  for (var k = 0; k < 3; k++) {
    let sx = core * sin(rs * 40. + f32(k) * 2.094 + pln * 1.571 + h * (.1 + .18 * rs));
    if (abs(x - sx) < .065 && h < H - .4) { strand = true; }
  }
  let rowH = .2 / max(full, .35);
  let reach = wl * (1. - .5 * tN * tN);
  var leafV = -1.; var hc = 0.;
  let r0 = floor(h / rowH);
  for (var r = 0; r < 3; r++) {
    let row = r0 - f32(r);
    let hr = hs(row * 13.13 + sd * 7.7 + rs * 91.3 + pln * 3.1);
    if (hs(hr * 31.7 + row) > full * .95 + .2) { continue; }
    let e = core * .5 + reach * (.4 + .6 * hr);
    let q = (ax - core * .3) / max(e, .05);
    if (q < 0. || q > 1.) { continue; }
    let y0 = (row + hs(row * 3.7 + rs * 17. + sd) * .5) * rowH;
    let rise = q * (.3 + .55 * hr) * reach;
    let wb = (.07 + .07 * hr) * pow(max(sin(3.14159 * pow(max(q, 1e-4), .6)), 1e-4), .6);
    if (abs(h - (y0 + rise)) < wb) { leafV = max(leafV, q); hc = hr; }
  }
  let cov = leafV >= 0. || strand;
  if (!cov || bay4(i.cp.xy) >= i.kd.z) { discard; }
  var col = vec3f(.10, .11, .035); var trn = .2; var irid = 0.;
  if (leafV >= 0.) {
    let pick = fract(hc * 7.31);
    let green = mix(mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), hc), vec3f(.25, .17, .025), step(.72, fract(hc * 3.7)));
    let gold = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), hc);
    let violet = mix(mix(vec3f(.02, .05, .065), vec3f(.05, .03, .08), hc), vec3f(.09, .03, .09), step(.8, fract(hc * 5.3)));
    if (kind == 1) { col = select(gold, violet, pick < .8); irid = select(0., .55, pick < .8); trn = select(1., .85, pick < .8); }
    else if (kind == 2) { col = select(green, gold, pick < .5); trn = select(.9, 1., pick < .5); }
    else { col = green; trn = .9; }
    col *= mix(.55, 1.08, leafV);
  }
  let alb = col * mix(.62, 1., sat(ax / max(core + wl * .6, .1))) * .9;
  let rgt = vec3f(i.n.z, 0., -i.n.x);
  var nf = i.n; if (!ff) { nf = -nf; }
  let n = normalize(nf * .75 + vec3f(0., .45, 0.) + rgt * sd * .35);
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus2(i.vw, dist);
  let V = normalize(g.cam.xyz - i.wp); let L = g.sun.xyz;
  let z = i.zv.x;
  let E = sunE(i.vw.y, z) * shadow1(i.wp + L * .3);
  let ndl = dot(n, L);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + hc * .22 + tN * .5 + .55));
  let albI = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), irid * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * trn;
  let trc = albI * mix(vec3f(1.), vec3f(1.5, 1.4, .75), trn * (1. - irid));
  let aov = sat((i.zv.y - .35) * 2.2) * mix(.45, 1., max(leafV, .3));
  let am = (amb(i.vw, n, i.zv.z, z) + amb(i.vw, -n, i.zv.z, z) * trn * .55 * vec3f(1.1, 1.15, .7) + side(i.vw, n, sat((i.zv.y - .35) * 1.8), z) * .6) * (.35 + .65 * aov);
  var c = E * (.06 + ca * 1.5) * (albI * max(ndl, 0.) + trc * tr) + albI * am;
  c += E * trc * trn * pow(sat(dot(-V, L)), 3.) * 1.2;
  return fin(fog(c, i.wp, z));
}
`;

	// ---------------------------------------------------------------- fish + mantas
	const W_ANIM = S_B + /* wgsl */`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f };
struct VO {
  @builtin(position) cp: vec4f,
  @location(0) wp: vec3f,
  @location(1) n: vec3f,
  @location(2) op: vec3f,
  @location(3) @interpolate(flat) sd: f32,
  @location(4) lt: f32,
  @location(5) vw: vec3f,
};
@vertex fn vsFish(i: VI) -> VO {
  var o: VO;
  let s = i.b.x; let h = vec3f(hs(s), hs(s + .37), hs(s + .71));
  let R = i.a.w; let t = g.cam.w;
  let ta = t * i.b.y + i.b.w * 6.3 + (h.x - .5) * (26. / R);
  let ph = i.b.w * 17.;
  let localCenter = i.a.xyz + vec3f(chU.x, 0., chU.y);
  let P = localCenter + vec3f(R * cos(ta), 2.2 * sin(3. * ta + ph), R * .6 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 6.6 * cos(3. * ta + ph), R * .6 * cos(ta))) * sign(i.b.y);
  let S = normalize(cross(vec3f(0., 1., 0.), T)); let Up = cross(T, S);
  let off = S * ((h.y - .5) * 5. + sin(t * .6 + s * 40.) * .5) + Up * ((h.z - .5) * 3.2 + cos(t * .5 + s * 31.) * .4);
  var l = i.p * i.b.z * (.75 + .5 * h.z);
  l.z += sin(t * 9. + s * 50. + l.x * 5.) * .22 * (.25 * i.b.z - l.x);
  var w = P + off + T * l.x + Up * l.y + S * l.z;
  w.y = min(w.y, g.mis.w - .6);
  w = seaOrbit(w, w + vec3f(chU.z - chU.x, 0., chU.w - chU.y));
  o.cp = g.vp * vec4f(w, 1.);
  o.wp = w;
  o.vw = w + vec3f(chU.z - chU.x, 0., chU.w - chU.y);
  o.n = T * i.n.x + Up * i.n.y + S * i.n.z;
  o.op = i.p;
  o.sd = s;
  o.lt = shadow1(w);
  return o;
}
@fragment fn fsFish(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.vw); let vv = vol(i.wp, i.vw);
  var alb = mix(vec3f(.50, .68, .80), vec3f(.10, .22, .40), ss(-.05, .2, i.op.y));
  alb = mix(alb, vec3f(.95, .8, .3), step(.86, fract(i.sd * 7.7)) * .6);
  let E = sunE(i.vw.y, z) * i.lt;
  var c = alb * (E * (.25 + .75 * sat(dot(n, L))) + amb(i.vw, n, vv.g, z) * 1.3);
  c += E * pow(sat(dot(n, normalize(V + L))), 24.) * 1.6 + vec3f(.3, .6, .7) * pow(1. - sat(dot(n, V)), 3.) * .25 * vv.g;
  return fin(fog(c, i.wp, z));
}
@vertex fn vsManta(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let localCenter = i.a.xyz + vec3f(chU.x, 0., chU.y);
  let P = localCenter + vec3f(R * cos(ta), 2.5 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 5. * cos(2. * ta + i.b.w) * 1., R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.28 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let u = i.n.w; let au = abs(u);
  let fp = t * 1.25 + i.b.w * 5. - au * 1.2;
  let amp = .36 * pow(au, 1.6);
  var l = i.p;
  l.y += amp * sin(fp) - .1 * sin(t * 1.25 + i.b.w * 5.);
  let tail = ss(-.5, -1.9, l.z) * step(au, .001);
  l.x += tail * sin(t * .8 + l.z * 2.) * .12;
  let sl = (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(u);
  let ln = normalize(vec3f(i.n.x - sl * i.n.y, i.n.y + sl * i.n.x, i.n.z));
  var w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  w.y = min(w.y, g.mis.w - 1.0);
  w = seaOrbit(w, w + vec3f(chU.z - chU.x, 0., chU.w - chU.y));
  o.cp = g.vp * vec4f(w, 1.);
  o.wp = w;
  o.vw = w + vec3f(chU.z - chU.x, 0., chU.w - chU.y);
  o.n = S * ln.x + Up * ln.y + T * ln.z;
  o.op = i.p;
  o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsManta(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus(i.vw, dist);
  let tx = textureSample(tD, sR, i.op.xz * .9 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .5); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.vw); let vv = vol(i.wp, i.vw);
  let top = ss(-.2, .25, normalize(i.n).y);
  let au = abs(i.op.x);
  let gill = ss(.25, .0, abs(au - .13) * 8.) * ss(.04, .12, i.op.z) * ss(.34, .26, i.op.z) * ss(.2, .8, sin(i.op.z * 110.));
  var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * gill);
  belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, au + tx.a * .35) + ss(-.1, -.4, i.op.z + tx.b * .2) * .7));
  var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
  back = mix(back, vec3f(.36, .46, .52), ss(.25, .0, abs(au - .26) * 3.5 + abs(i.op.z - .12) * 5.) * .8);
  let alb = mix(belly, back, top);
  let E = sunE(i.vw.y, z) * shadow4(i.wp + n * .3);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + tx.a * 1.5 + .55));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.vw, fillN, vv.g, z) * 1.1 + side(i.vw, n, 1., z) * .8);
  c += ir * vec3f(.35, .16, .6) * (.07 + .22 * tx.b) * (.4 + E.g * .2 * ca.g) * (1. - top * .3);
  c += E * pow(sat(dot(n, normalize(V + L))), 30.) * .5 * (.3 + ca);
  let sky = amb(i.vw, vec3f(0., 1., 0.), vv.g, z);
  c += alb * sky * ca * .45 * (1. - top) + sky * pow(1. - ndv, 3.) * .35;
  return fin(fog(c, i.wp, z));
}
`;

	return { W_DENS, W_DETAIL, W_MIP, W_SOLID, W_LEAF, W_ANIM };

}

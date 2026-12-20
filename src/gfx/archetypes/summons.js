import { registerArchetype } from '../passes/entities.js';
import { glsl } from '../shaderlib.js';

registerArchetype({
  id: 'skeleton', boundY: 0.78, boundR: 1.0, steps: 52,
  glsl: glsl`
vec3 sHip, sChest, sHead, sHandL, sHandR, sFootL, sFootR, sBlade;
void entPose() {
  float w = ePose.x, act = ePose.y, at = ePose.z, mv = ePose.w;
  float s = sin(w), c = cos(w);
  float bob = abs(c) * 0.05 * mv + 0.015 * sin(uTime * 2.5 + eLook.x * 6.0);
  sHip = vec3(0.0, 0.44 + bob, 0.0);
  sChest = sHip + vec3(0.0, 0.28, mv * 0.08);
  sHead = sChest + vec3(0.0, 0.36, 0.04);
  sFootL = vec3(-0.12, 0.06 + max(cos(w), 0.0) * 0.14 * mv, s * 0.34 * mv);
  sFootR = vec3(0.12, 0.06 + max(-cos(w), 0.0) * 0.14 * mv, -s * 0.34 * mv);
  sHandL = sChest + vec3(-0.26, -0.14, -s * 0.22 * mv + 0.08);
  sHandR = sChest + vec3(0.26, -0.12, s * 0.22 * mv + 0.12);
  sBlade = normalize(vec3(0.2, 0.78, 0.58));
  if (act > 0.5 && act < 1.5) {
    float wind = smoothstep(0.0, 0.25, at), cut = smoothstep(0.25, 0.55, at), rec = smoothstep(0.65, 1.0, at);
    float ang = mix(mix(0.3, 2.0, wind), -1.0, cut);
    vec3 st = sChest + vec3(sin(ang) * 0.44, 0.16 * (1.0 - cut), cos(ang) * 0.44);
    sHandR = mix(st, sHandR, rec);
    sBlade = normalize(mix(normalize(vec3(sin(ang), 0.3, cos(ang))), sBlade, rec));
  } else if (act > 2.5 && act < 3.5) {
    float k = 1.0 - at;
    sChest.z -= 0.09 * k; sHead.z -= 0.13 * k;
  }
}

float entMap(vec3 p, out float mat) {
  vec3 hp = p - sHead;
  float skull = length(hp) - 0.22;
  float jaw = sdRoundBox(hp - vec3(0.0, -0.17, 0.07), vec3(0.11, 0.07, 0.11), 0.03);
  float d = smin(skull, jaw, 0.04);
  mat = 0.0;
  float spine = sdCapsule(p, sHip, sChest + vec3(0.0, 0.14, 0.0), 0.042);
  float pelvis = sdEllipsoid(p - sHip, vec3(0.16, 0.07, 0.1));
  float ribs = 1e5;
  for (int i = 0; i < 3; i++) {
    float y = sChest.y - 0.08 + float(i) * 0.085;
    vec3 rp = p - vec3(0.0, y, sChest.z);
    ribs = min(ribs, abs(length(rp.xz / vec2(0.19, 0.13)) - 1.0) * 0.11 + max(abs(rp.y) - 0.022, 0.0));
  }
  float limbs = min(
    min(sdCapsule(p, sHip + vec3(-0.11, -0.02, 0.0), sFootL, 0.038), sdCapsule(p, sHip + vec3(0.11, -0.02, 0.0), sFootR, 0.038)),
    min(sdCapsule(p, sChest + vec3(-0.18, 0.08, 0.0), sHandL, 0.034), sdCapsule(p, sChest + vec3(0.18, 0.08, 0.0), sHandR, 0.034))
  );
  float bone = min(min(spine, pelvis), min(ribs, limbs));
  if (bone < d) { d = bone; mat = 0.0; }
  float pauldron = min(
    sdEllipsoid(p - (sChest + vec3(-0.2, 0.1, 0.0)), vec3(0.11, 0.08, 0.1)),
    sdEllipsoid(p - (sChest + vec3(0.2, 0.1, 0.0)), vec3(0.11, 0.08, 0.1))
  );
  if (pauldron < d) { d = pauldron; mat = 1.0; }
  float weapon = sdCapsule(p, sHandR - sBlade * 0.12, sHandR + sBlade * 0.72, 0.036);
  float guard = sdCapsule(p, sHandR + sBlade * 0.12 - vec3(0.11, 0.0, 0.0), sHandR + sBlade * 0.12 + vec3(0.11, 0.0, 0.0), 0.025);
  float w = min(weapon, guard);
  if (w < d) { d = w; mat = 2.0; }
  return d * 0.9;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  if (mat > 1.5) { s.albedo = eColC; s.cover = 0.85; return; }
  if (mat > 0.5) { s.albedo = eColB; s.cover = 0.88; return; }
  s.albedo = eColA; s.cover = 0.35; s.wrap = 0.35;
  vec3 hp = p - sHead;
  if (hp.z > 0.08 && length(hp) < 0.26) {
    vec2 e = vec2(abs(hp.x) - 0.075, hp.y - 0.01);
    float sock = smoothstep(0.06, 0.04, length(e));
    float glow = smoothstep(0.03, 0.018, length(e));
    if (sock > 0.3) { s.albedo = mix(INK_BLACK, eColB, glow); s.cover = 0.95; s.solid = 1.0; s.ink = 0.0; }
    float teeth = penLine(hp.y + 0.15) * step(abs(hp.x), 0.075);
    s.ink = max(s.ink, teeth);
  }
}
`,
});

registerArchetype({
  id: 'wraith', boundY: 0.92, boundR: 0.95, steps: 48,
  glsl: glsl`
float wBob, wTilt;
void entPose() {
  float at = ePose.z;
  wBob = 0.24 + 0.09 * sin(uTime * 3.1 + eLook.x * 6.28);
  wTilt = ePose.w * 0.22 + (ePose.y > 0.5 && ePose.y < 1.5 ? sin(saturate(at) * PI) * 0.35 : 0.0);
}

float entMap(vec3 p, out float mat) {
  p.y -= wBob;
  p.zy = rot2(wTilt) * p.zy;
  float hood = length(p - vec3(0.0, 0.88, 0.02)) - 0.24;
  float cloak = sdTaper(p, vec3(0.0, 0.14, 0.0), vec3(0.0, 0.78, 0.0), 0.34, 0.18);
  float tail = sdEllipsoid(p - vec3(0.0, 0.12, -0.08), vec3(0.24, 0.14, 0.24));
  float d = smin(hood, smin(cloak, tail, 0.08), 0.07);
  mat = 0.0;
  float orb = length(p - vec3(0.28, 0.58 + 0.05 * sin(uTime * 4.0), 0.22)) - 0.11;
  if (orb < d) { d = orb; mat = 1.0; }
  return d * 0.88;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  p.y -= wBob;
  p.zy = rot2(wTilt) * p.zy;
  if (mat > 0.5) { s.albedo = eColC; s.cover = 0.9; s.solid = 0.8; return; }
  s.albedo = mix(eColA, eColB, smoothstep(0.15, 0.9, p.y));
  s.cover = 0.78; s.wrap = 0.45;
  vec3 hp = p - vec3(0.0, 0.88, 0.02);
  if (hp.z > 0.06 && length(hp) < 0.27) {
    float cowl = smoothstep(0.16, 0.11, length(hp.xy));
    if (cowl > 0.2) { s.albedo = INK_BLACK; s.cover = 0.96; }
    vec2 e = vec2(abs(hp.x) - 0.065, hp.y + 0.01);
    float eye = smoothstep(0.036, 0.018, length(e));
    if (eye > 0.3) { s.albedo = eColC; s.cover = 0.95; s.solid = 1.0; }
  }
}
`,
});

registerArchetype({
  id: 'golem', boundY: 0.95, boundR: 1.25, steps: 56,
  glsl: glsl`
vec3 gTorso, gHead, gArmL, gArmR, gLegL, gLegR;
void entPose() {
  float w = ePose.x, act = ePose.y, at = ePose.z, mv = ePose.w;
  float s = sin(w), c = cos(w);
  float stomp = abs(c) * 0.05 * mv + 0.02 * sin(uTime * 1.8 + eLook.x * 6.0);
  gTorso = vec3(0.0, 0.78 + stomp, 0.04 * mv);
  gHead = gTorso + vec3(0.0, 0.42, 0.14);
  gLegL = vec3(-0.26, 0.12 + max(cos(w), 0.0) * 0.12 * mv, s * 0.26 * mv);
  gLegR = vec3(0.26, 0.12 + max(-cos(w), 0.0) * 0.12 * mv, -s * 0.26 * mv);
  gArmL = gTorso + vec3(-0.48, -0.24, -s * 0.24 * mv + 0.1);
  gArmR = gTorso + vec3(0.48, -0.24, s * 0.24 * mv + 0.1);
  if (act > 0.5 && act < 1.5) {
    float raise = smoothstep(0.0, 0.35, at), slam = smoothstep(0.35, 0.62, at), rec = smoothstep(0.7, 1.0, at);
    float lift = mix(mix(0.0, 0.62, raise), -0.32, slam) * (1.0 - rec);
    float fwd = mix(0.1, 0.52, slam) * (1.0 - rec);
    gArmL += vec3(0.08, lift, fwd);
    gArmR += vec3(-0.08, lift, fwd);
    gTorso.z += 0.12 * slam * (1.0 - rec);
  }
}

float entMap(vec3 p, out float mat) {
  float chest = sdRoundBox(p - gTorso, vec3(0.38, 0.34, 0.26), 0.1);
  float shoulders = min(
    sdEllipsoid(p - (gTorso + vec3(-0.44, 0.18, 0.0)), vec3(0.22, 0.18, 0.2)),
    sdEllipsoid(p - (gTorso + vec3(0.44, 0.18, 0.0)), vec3(0.22, 0.18, 0.2))
  );
  float head = sdRoundBox(p - gHead, vec3(0.18, 0.16, 0.18), 0.06);
  float legs = min(
    sdTaper(p, gLegL, gTorso + vec3(-0.22, -0.24, 0.0), 0.15, 0.14),
    sdTaper(p, gLegR, gTorso + vec3(0.22, -0.24, 0.0), 0.15, 0.14)
  );
  float arms = min(
    sdTaper(p, gArmL, gTorso + vec3(-0.44, 0.14, 0.0), 0.17, 0.12),
    sdTaper(p, gArmR, gTorso + vec3(0.44, 0.14, 0.0), 0.17, 0.12)
  );
  float d = smin(min(chest, shoulders), min(head, min(legs, arms)), 0.06);
  mat = 0.0;
  float core = length(p - (gTorso + vec3(0.0, 0.04, 0.24))) - 0.13;
  if (core < d) { d = core; mat = 2.0; }
  float horns = min(
    sdCapsule(p, gHead + vec3(-0.14, 0.1, 0.0), gHead + vec3(-0.24, 0.28, 0.05), 0.04),
    sdCapsule(p, gHead + vec3(0.14, 0.1, 0.0), gHead + vec3(0.24, 0.28, 0.05), 0.04)
  );
  if (horns < d) { d = horns; mat = 1.0; }
  return d * 0.88;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  if (mat > 1.5) { s.albedo = eColC; s.cover = 0.95; s.solid = 0.9; return; }
  if (mat > 0.5) { s.albedo = eColB; s.cover = 0.72; return; }
  s.albedo = eColA; s.cover = 0.78; s.wrap = 0.3;
  vec3 hp = p - gHead;
  if (hp.z > 0.1 && length(hp) < 0.26) {
    vec2 e = vec2(abs(hp.x) - 0.07, hp.y - 0.01);
    float eye = smoothstep(0.042, 0.022, length(e));
    if (eye > 0.35) { s.albedo = eColC; s.cover = 0.96; s.solid = 1.0; }
  }
}
`,
});

import { registerArchetype } from '../passes/entities.js';
import { glsl } from '../shaderlib.js';

registerArchetype({
  id: 'pet_fox', boundY: 0.45, boundR: 0.85, steps: 48,
  glsl: glsl`
vec3 fBody, fHead, fTailTip, fPawFL, fPawFR, fPawBL, fPawBR;
float fWag;
void entPose() {
  float w = ePose.x, mv = ePose.w;
  float s = sin(w), c = cos(w);
  float hop = abs(s) * 0.09 * mv + 0.015 * sin(uTime * 3.4 + eLook.x * 6.0);
  fWag = sin(uTime * 6.5 + eLook.x * 6.0) * (0.14 + 0.1 * mv);
  fBody = vec3(0.0, 0.30 + hop, 0.0);
  fHead = fBody + vec3(0.0, 0.21, 0.25);
  fTailTip = fBody + vec3(fWag, 0.22 + 0.04 * abs(c), -0.44);
  fPawFL = vec3(-0.11, 0.05 + max(s, 0.0) * 0.12 * mv, 0.17 + c * 0.16 * mv);
  fPawFR = vec3(0.11, 0.05 + max(-s, 0.0) * 0.12 * mv, 0.17 - c * 0.16 * mv);
  fPawBL = vec3(-0.11, 0.05 + max(-s, 0.0) * 0.12 * mv, -0.17 - c * 0.16 * mv);
  fPawBR = vec3(0.11, 0.05 + max(s, 0.0) * 0.12 * mv, -0.17 + c * 0.16 * mv);
}

float entMap(vec3 p, out float mat) {
  float torso = sdEllipsoid(p - fBody, vec3(0.18, 0.14, 0.26));
  float head = sdEllipsoid(p - fHead, vec3(0.16, 0.14, 0.16));
  float snout = sdEllipsoid(p - (fHead + vec3(0.0, -0.03, 0.15)), vec3(0.075, 0.06, 0.11));
  float earL = sdTaper(p, fHead + vec3(-0.10, 0.09, -0.01), fHead + vec3(-0.14, 0.26, 0.02), 0.065, 0.018);
  float earR = sdTaper(p, fHead + vec3(0.10, 0.09, -0.01), fHead + vec3(0.14, 0.26, 0.02), 0.065, 0.018);
  float legs = min(
    min(sdCapsule(p, fBody + vec3(-0.10, -0.04, 0.14), fPawFL, 0.042), sdCapsule(p, fBody + vec3(0.10, -0.04, 0.14), fPawFR, 0.042)),
    min(sdCapsule(p, fBody + vec3(-0.10, -0.04, -0.14), fPawBL, 0.042), sdCapsule(p, fBody + vec3(0.10, -0.04, -0.14), fPawBR, 0.042))
  );
  float d = smin(smin(torso, head, 0.06), snout, 0.04);
  d = smin(d, min(earL, earR), 0.025);
  d = smin(d, legs, 0.03);
  mat = 0.0;

  float tailBase = sdTaper(p, fBody + vec3(0.0, 0.04, -0.22), fTailTip, 0.07, 0.12);
  if (tailBase < d) {
    d = smin(d, tailBase, 0.04);
    float along = saturate(dot(p - (fBody + vec3(0.0, 0.04, -0.22)), normalize(fTailTip - (fBody + vec3(0.0, 0.04, -0.22)))) / 0.30);
    mat = along > 0.62 ? 1.0 : 0.0;
  }
  float scarf = sdEllipsoid(p - (fBody + vec3(0.0, 0.11, 0.16)), vec3(0.14, 0.055, 0.12));
  if (scarf < d) { d = scarf; mat = 2.0; }
  return d * 0.9;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  if (mat > 1.5) { s.albedo = eColC; s.cover = 0.88; return; }
  if (mat > 0.5) { s.albedo = eColB; s.cover = 0.55; s.wrap = 0.35; return; }
  s.albedo = eColA; s.cover = 0.82; s.wrap = 0.35;
  vec3 bp = p - fBody;
  if (bp.y < -0.02 && bp.z > -0.12) { s.albedo = eColB; s.cover = 0.55; }
  vec3 hp = p - fHead;
  if (hp.z > 0.04 && length(hp) < 0.25) {
    vec2 eye = vec2(abs(hp.x) - 0.068, hp.y - 0.02);
    if (length(eye) < 0.032) { s.albedo = INK_BLACK; s.cover = 0.96; s.solid = 1.0; }
    vec3 nose = hp - vec3(0.0, -0.02, 0.25);
    if (length(nose) < 0.034) { s.albedo = INK_BLACK; s.cover = 0.96; s.solid = 1.0; }
  }
}
`,
});

registerArchetype({
  id: 'pet_owl', boundY: 0.65, boundR: 0.78, steps: 46,
  glsl: glsl`
float oBob, oFlap;
void entPose() {
  float mv = ePose.w;
  oBob = 0.42 + 0.09 * sin(uTime * 3.6 + eLook.x * 6.0);
  oFlap = sin(uTime * (8.5 + mv * 5.0)) * (0.28 + 0.35 * mv);
}

float entMap(vec3 p, out float mat) {
  p.y -= oBob;
  float body = sdEllipsoid(p, vec3(0.22, 0.25, 0.20));
  float tuftL = sdTaper(p, vec3(-0.12, 0.20, 0.02), vec3(-0.19, 0.32, -0.02), 0.055, 0.015);
  float tuftR = sdTaper(p, vec3(0.12, 0.20, 0.02), vec3(0.19, 0.32, -0.02), 0.055, 0.015);
  float d = smin(body, min(tuftL, tuftR), 0.03);
  mat = 0.0;

  vec3 wl = p - vec3(-0.20, 0.04, 0.0);
  wl.xy = rot2(oFlap + 0.25) * wl.xy;
  float wingL = sdEllipsoid(wl - vec3(-0.13, 0.0, 0.0), vec3(0.16, 0.055, 0.14));
  vec3 wr = p - vec3(0.20, 0.04, 0.0);
  wr.xy = rot2(-oFlap - 0.25) * wr.xy;
  float wingR = sdEllipsoid(wr - vec3(0.13, 0.0, 0.0), vec3(0.16, 0.055, 0.14));
  float wings = min(wingL, wingR);
  if (wings < d) { d = smin(d, wings, 0.03); mat = 0.0; }

  float beak = sdTaper(p, vec3(0.0, 0.04, 0.17), vec3(0.0, 0.01, 0.27), 0.055, 0.014);
  if (beak < d) { d = beak; mat = 2.0; }
  return d * 0.9;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  p.y -= oBob;
  if (mat > 1.5) { s.albedo = eColC; s.cover = 0.92; return; }
  s.albedo = eColA; s.cover = 0.80; s.wrap = 0.35;
  if (p.z > 0.06 && p.y < 0.06 && abs(p.x) < 0.16) { s.albedo = eColB; s.cover = 0.52; }
  if (p.z > 0.08 && p.y > 0.02) {
    vec2 eye = vec2(abs(p.x) - 0.085, p.y - 0.10);
    float ring = length(eye);
    if (ring < 0.072) { s.albedo = eColB; s.cover = 0.45; }
    if (ring < 0.048) { s.albedo = eColC; s.cover = 0.92; s.solid = 0.7; }
    if (ring < 0.024) { s.albedo = INK_BLACK; s.cover = 0.98; s.solid = 1.0; }
  }
}
`,
});

registerArchetype({
  id: 'pet_slime', boundY: 0.40, boundR: 0.72, steps: 42,
  glsl: glsl`
float slHop, slSquash;
void entPose() {
  float w = ePose.x, mv = ePose.w;
  float b = sin(w + uTime * 2.2);
  slHop = max(b, 0.0) * (0.06 + 0.16 * mv);
  slSquash = b * (0.06 + 0.12 * mv);
}

float entMap(vec3 p, out float mat) {
  vec3 q = p - vec3(0.0, 0.24 + slHop, 0.0);
  q.y /= (1.0 + slSquash);
  q.xz *= (1.0 + slSquash * 0.5);
  float base = sdEllipsoid(q, vec3(0.28, 0.23, 0.28));
  float top = sdEllipsoid(q - vec3(0.0, 0.14, 0.0), vec3(0.16, 0.14, 0.16));
  float d = smin(base, top, 0.12);
  mat = 0.0;
  float halo = sdSphere(p - vec3(0.0, 0.54 + slHop + 0.04 * sin(uTime * 4.0), 0.0), 0.075);
  if (halo < d) { d = halo; mat = 2.0; }
  return d * 0.88;
}

void entSurf(vec3 p, float mat, inout Surf s) {
  if (mat > 1.5) { s.albedo = eColC; s.cover = 0.95; s.solid = 0.9; return; }
  s.albedo = mix(eColA, eColB, smoothstep(0.08, 0.44, p.y - slHop));
  s.cover = 0.72; s.wrap = 0.5;
  vec3 q = p - vec3(0.0, 0.24 + slHop, 0.0);
  if (q.z > 0.10) {
    vec2 eye = vec2(abs(q.x) - 0.085, q.y - 0.04);
    if (length(eye) < 0.036) { s.albedo = INK_BLACK; s.cover = 0.98; s.solid = 1.0; }
    vec2 blush = vec2(abs(q.x) - 0.145, q.y + 0.015);
    if (length(blush) < 0.032) { s.albedo = eColC; s.cover = 0.82; }
  }
}
`,
});

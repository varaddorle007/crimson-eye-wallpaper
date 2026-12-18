/* Glyphwall print: the shared half of the wallpapers made from a real picture (a painting, a photograph).
 * The picture is a texture; the scene lights it, moves things in front of it and over it, and post() prints
 * the result in a few inks with an ordered dither, one ink per dot, the way the dot-style mockups were made.
 *
 *   GWPrint.GLSL       uniforms and helpers for the scene: uImg, uView, uAsp, uAI, uvOf(p), pOf(uv),
 *                      the inks, printInk(col, p0) and the globals a scene sets to keep its own colours:
 *                        gKeep / gKeepC: this dot keeps the colour gKeepC (a flame, an ember, an eye)
 *                        gMidW / gMidC:  the middle ink here is gMidC (gold canals, neon of a sign)
 *   GWPrint.texture(gl, img)            the picture as a texture
 *   GWPrint.view(asp, ai, cx, cy, maxH) the window onto it for a screen shape: [cx, cy, halfW, halfH] in uv
 *   GWPrint.load(data, then)            decode the embedded picture, then start
 *   GWPrint.inks(gl, u, cols)           set the four inks from [deep, mid, light, cold]
 */
(function () {
'use strict';
const GLSL = `
uniform sampler2D uImg;
uniform vec4 uView;                                // the window onto the picture: centre (u, v), half size (u, v)
uniform float uAsp, uAI;                           // screen aspect; the picture's width over its height
uniform vec3 uInkDeep, uInkMid, uInkLight, uInkCold;
uniform vec4 uTone;                                // print: dark point, light point, curve, how much the cold ink takes the shadows
uniform float uSpeck;                               // specks of ink scattered in the dark (0 = none)
float gKeep, gMidW;
vec3 gKeepC, gMidC;
vec2 uvOf(vec2 p) { return vec2(uView.x + p.x / uAsp * uView.z, uView.y - p.y * uView.w); }
vec2 pOf(vec2 uv) { return vec2((uv.x - uView.x) / uView.z * uAsp, -(uv.y - uView.y) / uView.w); }
vec3 img(vec2 uv) { return texture(uImg, clamp(uv, vec2(0.001), vec2(0.999))).rgb; }
void printReset() { gKeep = 0.0; gMidW = 0.0; gKeepC = vec3(0.0); gMidC = vec3(0.0); }
const float BAY[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
vec3 printInk(vec3 col, vec2 p0) {
  vec2 px = vec2(p0.x * uUnit + 0.5 * uRes.x, 0.5 * uRes.y - p0.y * uUnit) - uOff;
  ivec2 c = ivec2(floor(px / uCell));
  float thr = BAY[(c.y & 3) * 4 + (c.x & 3)] / 16.0;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  float t = pow(clamp((l - uTone.x) / (uTone.y - uTone.x), 0.0, 1.0), uTone.z);
  float v = t < 0.15 ? t / 0.15 : (t < 0.45 ? 1.0 + (t - 0.15) / 0.3 : (t < 0.8 ? 2.0 + (t - 0.45) / 0.35 : 3.0));
  int lvl = int(min(3.0, floor(v + thr)));
  vec3 mid = gMidW > 0.05 ? gMidC / gMidW : uInkMid;
  vec3 ink = lvl == 0 ? vec3(0.0) : (lvl == 1 ? uInkDeep : (lvl == 2 ? mid : uInkLight));
  float hr = hash12(vec2(c) * 0.71 + 3.3);
  float cold = clamp((0.24 - l) * 3.0, 0.0, 1.0) * step(0.06, l) * uTone.w;
  if (lvl == 1 && hr < cold) ink = uInkCold;
  if (lvl == 0 && hash12(vec2(c) * 0.37 + 1.7) < (0.006 + 0.05 * clamp(l * 5.0, 0.0, 1.0)) * uSpeck) ink = uInkDeep * 0.6;
  if (gKeep > 0.12) ink = gKeepC / max(gKeep, 1e-3);
  return ink;
}
`;
function texture(gl, img) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  GW.texParams(false);
  return t;
}
function view(asp, ai, cx, cy, maxH) {
  let hy = Math.min(maxH, 0.5 * ai / asp * 0.985), hx = hy * asp / ai;
  if (hx > 0.495) { hx = 0.495; hy = hx * ai / asp; }
  return [Math.min(Math.max(cx, hx + 0.004), 1 - hx - 0.004), Math.min(Math.max(cy, hy + 0.004), 1 - hy - 0.004), hx, hy];
}
function load(data, then) { const im = new Image(); im.onload = () => then(im); im.src = data.src; }
function inks(gl, u, c) { gl.uniform3fv(u.uInkDeep, c[0]); gl.uniform3fv(u.uInkMid, c[1]); gl.uniform3fv(u.uInkLight, c[2]); gl.uniform3fv(u.uInkCold, c[3]); }
window.GWPrint = { GLSL, texture, view, load, inks };
})();

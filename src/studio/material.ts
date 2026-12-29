import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
} from 'three'
import type { Clay } from '../model/clay'

// One tileable field shared by wood, brushed metal and clay. Mipmaps
// suppress the finest grains as the player zooms out.
export function grainField(size = 512) {
  const data = new Uint8Array(size * size * 4)
  let seed = 7934
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const tex = new DataTexture(data, size, size, RGBAFormat)
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export const objectVertex = /* glsl */ `
varying vec3 local, world, n;
varying vec2 st;
#ifdef CLAY
attribute vec3 surface;
varying vec3 info, axis;
#endif
void main() {
  local = position;
  world = (modelMatrix * vec4(position,1.)).xyz;
  n = mat3(modelMatrix) * normal;
  st = uv;
  #ifdef CLAY
  info = surface;
  axis = mat3(modelMatrix)*vec3(position.x,0.,position.z);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
}`

const clayFragment = /* glsl */ `
uniform sampler2D grain, glaze;
uniform float painted, fired, glow;
uniform float height, dry, body;
uniform vec3 eye;
varying vec3 local, world, n;
varying vec2 st;
varying vec3 info, axis;

void main() {
  float r = length(local.xz);
  vec2 p = vec2(local.x + local.z * 0.6, local.y - local.z * 0.75);
  vec4 fine = texture2D(grain, p * 0.11);
  vec4 medium = texture2D(grain, p * 0.017);
  float cloud = texture2D(grain, p * 0.002).b - 0.5;
  float warp = sin(local.x * 1.9 + local.y) * 0.025 + sin(local.z * 3.6) * 0.009;
  float ring = local.y + warp + r * 0.55;
  float bands = sin(ring * 12.0 + 1.2 * sin(ring * 6.) + cloud * 0.5);
  float stria = sin(ring * 41. + sin(ring * 9.) * 2.);
  float grainy = fine.r - 0.5;
  float ridge = bands * 0.051 + stria * 0.024 + (texture2D(grain, vec2(0.2, ring * 0.052)).r - 0.5) * 0.07;
  float marks = 1. - 0.92*info.z;
  ridge *= marks * (1.-0.52*dry);
  vec3 N = normalize(n);
  vec3 radial = axis / max(length(axis), 0.01);
  vec3 tangent = normalize(vec3(0.,1.,0.) - radial * N.y + 0.001);
  N = normalize(N + (fine.rgb-0.5)*(0.056 + 0.084 * marks) + (medium.rgb-0.5)*0.037 + ridge*tangent);
  vec3 sun = normalize(vec3(-0.85, 0.86, 0.32));
  float NoL = dot(N,sun);
  float light = smoothstep(-0.5,1.1, NoL);
  float ao = 1.0 - info.x * clamp((height - local.y) * 0.5, 0., 0.67);
  float shade = 0.68 + 0.32 * smoothstep(0.,0.55,local.y);
  vec3 tint = mix(vec3(0.41,0.19,0.105), vec3(0.88,0.56,0.365), light);
  tint += 0.045 * max(0., -NoL) + 0.046 * cloud;
  tint += 0.083 * grainy + marks * (0.016 * bands + 0.012 * stria);
  tint -= 0.13 * smoothstep(0.78,0.98,fine.b);
  tint -= info.y * 1.35;
  vec3 reflected = reflect(-eye, N);
  float fresnel = pow(1. - max(dot(N,eye),0.), 3.);
  float wet = pow(max(0.,dot(N,normalize(sun+eye))), 57.);
  float sky = smoothstep(0.35,0.95,reflected.y);
  float window = smoothstep(-0.2,0.62,-reflected.x) * smoothstep(-0.35,0.4,reflected.y);
  float rim = max(dot(N,normalize(vec3(0.55,0.37,-0.84))),0.);
  vec3 gloss = vec3(1.,0.92,0.8) * (0.32*wet + 0.11*window + sky*0.048 + 0.29*pow(rim,4.) + fresnel*0.12);
  float sparkle = pow(max(0.,dot(N,normalize(sun+eye))),240.);
  float slick = (0.3 + 0.7*medium.r) * smoothstep(-0.1,0.76, -reflected.x);
  gloss += (sparkle * 0.24 + slick*0.086) * vec3(1.,0.93,0.84);
  vec3 bisque = tint * vec3(0.78,0.85,0.88) + vec3(0.21,0.195,0.164) + 0.045 * grainy;
  if (body > 1.5) {
    float flecks = 0.07 * smoothstep(0.74,0.95,medium.a) + 0.05*grainy;
    tint = tint * vec3(0.61,0.64,0.79) + flecks;
    bisque = bisque * vec3(0.57,0.51,0.53) + flecks;
    gloss *= 0.64;
  } else if (body > 0.5) {
    vec3 porcelain = mix(vec3(0.54,0.46,0.36), vec3(0.98,0.912,0.78),light);
    porcelain += 0.036*grainy + 0.025*cloud + 0.012*bands*marks - 0.85*info.y;
    tint = porcelain;
    bisque = porcelain * 0.81 + vec3(0.19,0.195,0.211);
    gloss *= 0.68;
  }
  vec3 clay = mix(tint + gloss, bisque + gloss * 0.12, dry);
  if (painted > 0.5) {
    float t = st.y * 0.5;
    vec4 layer = texture2D(glaze, vec2(st.x, mix(t, 1.-t, step(0.5,info.x))));
    vec3 pigment = layer.rgb / max(layer.a, 0.01);
    vec3 powder = mix(pigment, vec3(0.83,0.77,0.66), 0.22);
    vec3 hue = mix(powder, pigment, fired);
    float thickness = 0.038*cloud + 0.008*bands + 0.015*grainy - info.y*0.7;
    vec3 diffuse = hue * (vec3(0.56,0.51,0.48) + light*vec3(0.54,0.55,0.53) + thickness);
    // A broad sky reflection and the sharper window seen in fired glaze.
    vec3 clearNormal = normalize(mix(normalize(n),N,0.28));
    vec3 refl = reflect(-eye,clearNormal);
    float panes = smoothstep(0.01,0.06,abs(refl.z - 0.19))
      * smoothstep(0.01,0.06,abs(refl.y - 0.015));
    float rect = (1. - smoothstep(0.32,0.41,abs(refl.z - 0.19)))
      * (1. - smoothstep(0.45,0.69,abs(refl.y - 0.015))) * step(0.,-refl.x);
    float shine = pow(max(dot(clearNormal,normalize(sun+eye)),0.),120.);
    vec3 reflection = vec3(1.,0.97,0.92) * (rect*(0.06+0.185*panes) + 0.27*shine
      + fresnel*0.25 + 0.19*pow(rim,3.) + 0.06*sky);
    vec3 coat = diffuse + mix(gloss*0.29, reflection, fired);
    clay = mix(clay,coat,layer.a);
  }
  clay *= ao * shade;
  if (glow >= 0.) {
    vec3 embers = mix(vec3(0.16,0.044,0.016), vec3(1.0,0.372,0.054), glow);
    clay = clay*(0.12 + 0.37*glow) + embers * (0.55 + 0.46*fresnel + 0.42*(1.-st.y));
  }
  gl_FragColor = vec4(clay, 1.);
}`

export class ClayMaterial extends ShaderMaterial {
  constructor(grain: DataTexture) {
    super({
      uniforms: {
        body: { value: 0 },
        glow: { value: -1 },
        glaze: { value: null },
        painted: { value: 0 },
        fired: { value: 0 },
        dry: { value: 0 },
        grain: { value: grain },
        eye: { value: new Vector3() },
        height: { value: 1 },
      },
      defines: { CLAY: 1 },
      vertexShader: objectVertex,
      fragmentShader: clayFragment,
    })
  }
  update(c: Clay) {
    this.uniforms.height.value = c.height
  }
}

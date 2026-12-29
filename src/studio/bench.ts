import oakTexture from '../assets/oak.webp'
import { makeProps } from './props'
import {
  Group,
  InstancedMesh,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  type DataTexture,
  type Scene,
} from 'three'
import { objectVertex } from './material'

export function turned(points: number[][], color: string, metalness = 0, roughness = 0.58, segments = 144) {
  return new Mesh(
    new LatheGeometry(
      points.map(([r, h]) => new Vector2(r, h)),
      segments,
    ),
    new MeshStandardMaterial({ color, metalness, roughness }),
  )
}

const vertexShader = objectVertex
const common = /* glsl */ `
varying vec3 local, world, n;
varying vec2 st;
uniform sampler2D grain;
uniform float radius, stand, decals;
`
const table =
  common +
  /* glsl */ `
uniform sampler2D oak;
void main() {
  vec2 p = world.xz;
  vec3 wood = texture2D(oak, p / 46. + 0.5).rgb;
  float dist = length(p);
  // Mullions and reflected warm light from the window on the left.
  float x = p.x + p.y * 0.71;
  float z = p.y - p.x * 0.21;
  float pane = smoothstep(0.15, 1.5, abs(mod(x + 9., 12.) - 6.))
             * smoothstep(0., 2., abs(mod(z + 5., 16.) - 8.));
  float sun = (1.-smoothstep(-14.,8.,x)) * pane;
  float occlusion = smoothstep(stand - 0.6,stand + 2.9,dist);
  float shadow = smoothstep(stand, stand + 4., length(p - vec2(2.5,-0.65)));
  float castLight = mix(0.72,1.,shadow);
  vec3 c = wood * (vec3(0.85,0.82,0.81) + sun*vec3(0.38,0.43,0.43));
  c += sun*vec3(0.12,0.12,0.1) + 0.14 * (1.-smoothstep(-21.,-4.,p.y));
  c *= castLight * mix(0.36,1.,occlusion);
  c *= 1. - smoothstep(5.,21.,p.y)*0.23;
  gl_FragColor = vec4(c,smoothstep(-22.5,-20.,p.y));
}`

const steel =
  common +
  /* glsl */ `
void main() {
  vec2 p = local.xz;
  float r = length(p);
  float a = atan(world.z, world.x);
  float rings = abs(fract(r*0.84)-0.5);
  float cut = 1. - smoothstep(0.003,0.033,rings);
  float edge = 1. - smoothstep(0.,0.025,abs(rings-0.034));
  float lines = texture2D(grain,vec2(0.13,r * 0.068)).g-0.5;
  vec4 dust = texture2D(grain,p*0.074);
  float stains = texture2D(grain,p*0.0024).r;
  float beads = texture2D(grain, p*0.011 + dust.r*0.001).r;
  float reflection = pow(0.5+0.5*cos(2.*a+0.77),4.);
  float sun = 1.-smoothstep(-8.,5.,world.x);
  vec3 base = mix(vec3(0.435,0.422,0.392),vec3(0.76,0.732,0.66),sun);
  base += vec3(0.14,0.134,0.113)*reflection + 0.09*lines + 0.087*(dust.r-0.5);
  base += -0.17*cut + 0.087*edge;
  float slip = smoothstep(0.8,0.97,stains+0.21*lines+dust.b*0.062+0.15*beads);
  base += 0.036*sin(12.6*r + 0.8*stains) * (1. - smoothstep(0.3,0.9,beads));
  // The desktop preview caches metal and moving slip separately.
  if (decals < 0.) {
    gl_FragColor = vec4(vec3(0.66,0.48,0.345) * slip * 0.7, slip*0.7);
    return;
  }
  if (decals > 0.) {
    base = mix(base, vec3(0.66,0.48,0.345), slip*0.7);
    base = mix(base, vec3(0.71,0.46,0.32), (1.-smoothstep(radius,radius+0.8,r+lines*0.35))*0.68);
    base *= 0.5 + 0.5*smoothstep(radius-0.06,radius+0.22,r);
    base *= 0.67 + 0.33*smoothstep(radius-0.5,radius+1.23,r * 0.96);
    base *= 0.78 + 0.22*smoothstep(radius-0.56,radius+1.9,length(world.xz-vec2(1.4,0.26)));
  }
  base += 0.13 * smoothstep(8.32,8.39,r);
  float tick = (1.-smoothstep(0.072,0.1,abs(p.x)))*smoothstep(7.63,7.68,p.y);
  gl_FragColor = vec4(mix(base,vec3(1.,0.98,0.875),tick * decals),1.);
}`

export function makeBench(scene: Scene, grain: DataTexture) {
  const oak = new TextureLoader().load(oakTexture)
  oak.wrapS = oak.wrapT = RepeatWrapping
  oak.anisotropy = 4
  const radius = { value: 3 }
  const stand = { value: 8.6 }
  const decals = { value: 1 }
  const uniforms = { decals, stand, oak: { value: oak }, grain: { value: grain }, radius }
  const board = new Mesh(
    new PlaneGeometry(160, 45),
    new ShaderMaterial({ transparent: true, uniforms, vertexShader, fragmentShader: table }),
  )
  board.renderOrder = -5
  board.rotation.x = -Math.PI / 2
  board.position.set(0, -2.75, 0)
  const fixed = new Group()
  scene.add(fixed)
  const fascia = new Mesh(
    new PlaneGeometry(160, 95),
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader:
        common +
        `
      uniform sampler2D oak;
      void main() {
        vec3 wood = texture2D(oak,world.xy / 52.0).rgb;
        float bevel = smoothstep(-3.1,-2.74,world.y);
        gl_FragColor = vec4(wood * (0.55 + bevel*0.6),1.);
      }`,
    }),
  )
  fascia.position.set(0, -50.25, 22.5)
  scene.add(board, fascia)

  const lathe = (profile: number[][], shader: string) =>
    new Mesh(
      new LatheGeometry(
        profile.map(([r, h]) => new Vector2(r, h)),
        160,
      ),
      new ShaderMaterial({ uniforms, vertexShader, fragmentShader: common + shader }),
    )
  const pan = turned(
    [
      [8.55, -2.74],
      [8.83, -2.67],
      [9.25, -2.4],
      [9.92, -1.49],
      [9.97, -1.33],
      [9.87, -1.18],
      [9.67, -1.12],
      [9.58, -1.17],
      [9.5, -1.31],
      [9.25, -1.87],
      [8.72, -2.22],
      [8, -2.3],
      [0, -2.3],
    ],
    '#52615c',
  )
  fixed.add(pan)
  fixed.add(
    turned(
      [
        [9.92, -1.46],
        [9.99, -1.32],
        [9.96, -1.21],
        [9.79, -1.1],
        [9.63, -1.11],
        [9.54, -1.2],
        [9.5, -1.31],
      ],
      '#c1b79c',
      0.13,
    ),
  )
  fixed.add(
    turned(
      [
        [9.45, -1.48],
        [9.28, -1.93],
        [8.79, -2.23],
        [0, -2.23],
      ],
      '#45352a',
    ),
  )
  const wheel = new Group()
  const metal = new Group()
  wheel.add(metal)
  metal.add(
    lathe(
      [
        [7.39, -2.31],
        [7.7, -1.35],
        [8.36, -1.2],
        [8.48, -1.06],
        [8.49, -0.23],
        [8.48, -0.13],
        [8.4, -0.014],
        [8.32, 0],
      ],
      `
      void main(){
        float streak = texture2D(grain,vec2(local.y*0.09,0.13)).r-0.5;
        float dust = texture2D(grain,vec2(st.x*4.,local.y*0.039)).b;
        float x = world.x/8.5;
        float light = 0.71+0.33*n.y-0.26*x+0.16*cos(8.*x+3.2)+0.09*sin(16.*x);
        vec3 c = vec3(0.65,0.615,0.57)*light*(0.59+0.41*smoothstep(-1.1,-0.2,local.y));
        c += dust*0.047 + streak*0.076;
        c += 0.22*smoothstep(-0.24,-0.08,local.y);
        c += 0.54 * decals * (1.-smoothstep(0.07,0.1,abs(local.x)))*step(0.,local.z)*smoothstep(-0.53,-0.5,local.y);
        gl_FragColor=vec4(c,1.);
      }
    `,
    ),
  )
  metal.add(
    turned(
      [
        [8.49, -0.63],
        [8.5, -0.58],
        [8.48, -0.53],
      ],
      '#5e5b56',
      0.15,
    ),
  )
  const disk = new Mesh(
    new LatheGeometry([new Vector2(0, 0), new Vector2(8.4, 0)].reverse(), 160),
    new ShaderMaterial({ uniforms, vertexShader, fragmentShader: steel }),
  )
  metal.add(disk)
  // Raised specks and small spatters of slip turn with the metal.
  const drops = new InstancedMesh(
    new SphereGeometry(1, 8, 5),
    new MeshStandardMaterial({ color: '#ad7250', roughness: 0.42 }),
    102,
  )
  const stamp = new Object3D()
  let seed = 749
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  for (let i = 0; i < drops.count; i++) {
    const a = (i % 7) * 0.88 + random() ** 2 * 0.71
    const r = 3.08 + random() * 5.13
    const size = 0.013 + random() ** 3 * 0.079
    stamp.position.set(Math.sin(a) * r, -0.002, Math.cos(a) * r)
    stamp.rotation.y = a
    stamp.scale.set(size * 1.48, size * 0.38, size)
    stamp.updateMatrix()
    drops.setMatrixAt(i, stamp.matrix)
  }
  metal.add(drops)
  scene.add(wheel)
  const props = makeProps(grain, oak)
  scene.add(props)
  const plinth = new Group()
  plinth.add(
    lathe(
      [
        [5.9, -2.74],
        [6.3, -2.62],
        [6.34, -2.48],
        [6.24, -2.28],
        [6.22, -0.53],
        [6.43, -0.4],
        [6.45, -0.18],
        [6.34, -0.04],
        [6.18, 0],
        [0, 0],
      ],
      `
      uniform sampler2D oak;
      void main(){
        vec3 c = texture2D(oak,vec2(st.x*1.6,local.y*0.16+0.25)).rgb;
        float lit = 0.66+0.15*n.y-0.29*n.x;
        c = (c+0.07) * lit * (0.71 + 0.29*smoothstep(-2.65,-2.,local.y));
        gl_FragColor=vec4(c,1.);
      }
    `,
    ),
  )
  plinth.add(
    turned(
      [
        [6.24, -0.87],
        [6.25, -0.7],
        [6.22, -0.655],
      ],
      '#c69552',
      0.32,
    ),
  )
  const top = new Mesh(
    new LatheGeometry([new Vector2(6.24, 0.01), new Vector2(0, 0.01)], 144),
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader:
        common +
        `
      uniform sampler2D oak;
      void main() {
        float r = length(world.xz);
        vec3 c = texture2D(oak,world.xz * 0.038 + 0.28).rgb;
        c = mix(c,vec3(0.94,0.755,0.52),0.43) * (1.04 - 0.03*world.x);
        c *= 0.51 + 0.49*smoothstep(radius-0.12,radius+0.35,r);
        c *= 0.68 + 0.32*smoothstep(radius-0.8,radius+1.45,length(world.xz-vec2(1.1,0.4)));
        gl_FragColor = vec4(c, 1.);
      }`,
    }),
  )
  plinth.add(top)
  scene.add(plinth)
  plinth.visible = false
  return { props, wheel, disk, drops, decals, radius, oak, metal, fixed, plinth, board, fascia, stand }
}

import {
  CatmullRomCurve3,
  CircleGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type DataTexture,
  type Texture,
} from 'three'
import { objectVertex } from './material'

export function shadow(w: number, d: number, strength = 0.6) {
  const m = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { strength: { value: strength } },
    vertexShader: objectVertex,
    fragmentShader: `
      varying vec2 st;
      uniform float strength;
      void main(){
        float r = length(st*2.-1.);
        gl_FragColor = vec4(0.12,0.046,0.008, strength * (1. - smoothstep(0.26,1.,r)));
      }`,
  })
  const mesh = new Mesh(new PlaneGeometry(w, d), m)
  mesh.rotation.x = -Math.PI / 2
  return mesh
}

const lit = `
  varying vec3 local, world, n;
  varying vec2 st;
  uniform sampler2D grain, oak;
  float light(vec3 N) { return dot(normalize(N),normalize(vec3(-0.8,0.88,0.38))) * 0.5 + 0.5; }
  vec2 uv3(vec3 p) { return p.xy + p.z * vec2(0.61,0.7); }
`

function lathe(points: number[][], mat: MeshStandardMaterial | ShaderMaterial) {
  const geometry = new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    72,
  )
  return new Mesh(geometry, mat)
}

type Material = (code: string) => ShaderMaterial

function washBowl(material: Material, wood: ShaderMaterial) {
  const bowl = new Group()
  const stone = material(`
    void main() {
      vec3 N = normalize(n);
      vec4 g = texture2D(grain, uv3(local) * 0.078);
      float noise = texture2D(grain, uv3(local) * 0.004).r;
      vec3 ash = mix(vec3(0.22,0.247,0.201),vec3(0.65,0.67,0.51),light(N));
      float rim = smoothstep(2.69,2.78,local.y + 0.09*noise);
      ash = mix(ash,vec3(0.62,0.47,0.285)*(light(N)*0.5+0.64),rim);
      ash += 0.04*sin(local.y*22.+noise) + 0.075*(g.r-0.5) + 0.075*(noise-0.5);
      ash -= smoothstep(0.8,0.99,g.a) * 0.29;
      ash += 0.2 * pow(max(0.,dot(N,normalize(vec3(-0.5,0.64,0.62)))),20.);
      gl_FragColor=vec4(ash * (0.62 + 0.38*smoothstep(0.,0.95,local.y)),1.);
    }`)
  bowl.add(
    lathe(
      [
        [1.84, 0],
        [1.92, 0.08],
        [1.93, 0.3],
        [2.28, 0.47],
        [2.62, 0.82],
        [2.95, 1.43],
        [3.19, 2.19],
        [3.3, 2.71],
        [3.29, 2.82],
        [3.19, 2.9],
        [3.07, 2.86],
        [3.02, 2.78],
        [2.94, 2.3],
        [2.63, 1.16],
        [2, 0.5],
        [0, 0.49],
      ],
      stone,
    ),
  )
  const water = new Mesh(
    new CircleGeometry(3, 80),
    material(`
    void main(){
      float r = length(local.xy);
      float window = smoothstep(0.4,0.48, -local.x) * smoothstep(-1.9,-1.63,local.x)
        * smoothstep(0.1,0.22,abs(local.x + 1.25)) * smoothstep(-0.4,-0.25,local.y);
      vec3 c = mix(vec3(0.22,0.17,0.107),vec3(0.58,0.47,0.36),1.-smoothstep(0.9,3.,r));
      c += window*vec3(0.26,0.25,0.23) + 0.07*max(0.,-local.x);
      c += 0.43*smoothstep(2.89,3.,r);
      gl_FragColor=vec4(c,1.);
    }`),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = 2.35
  bowl.add(water)
  const brush = lathe(
    [
      [0.19, 0],
      [0.25, 1.4],
      [0.2, 7.2],
      [0.16, 7.35],
      [0, 7.38],
    ],
    wood,
  )
  brush.rotation.z = -0.55
  brush.position.set(0.6, 0.65, 0.16)
  bowl.add(brush)
  const dark = new MeshStandardMaterial({ color: '#3a261b', roughness: 0.5 })
  brush.add(
    lathe(
      [
        [0.21, 6.45],
        [0.211, 6.55],
        [0.204, 6.57],
      ],
      dark,
    ),
  )
  brush.add(
    lathe(
      [
        [0.204, 6.64],
        [0.205, 6.7],
      ],
      dark,
    ),
  )
  const s = shadow(8.7, 7.6, 0.73)
  s.position.set(0.89, 0.02, 0.1)
  const foot = shadow(5.55, 5.5, 0.78)
  foot.position.y = 0.025
  bowl.add(s, foot)
  return bowl
}

function clothAndSponge(material: Material) {
  const group = new Group()
  const cotton = material(`
    void main() {
      float d = min(st.y,1.-st.y);
      float thread = 0.048*sin(st.x*710.) + 0.043*sin(st.y*672.);
      vec4 g = texture2D(grain,st*0.74);
      float stripe = 1.-smoothstep(0.012,0.016,abs(d-0.073));
      stripe += 1.-smoothstep(0.003,0.007,abs(d-0.104));
      vec3 c = mix(vec3(0.98,0.89,0.74),vec3(0.42,0.48,0.45),stripe);
      c += thread + 0.12*(g.r-0.5);
      gl_FragColor=vec4(c*(0.48 + 0.6*light(n)) * (0.85 + 0.15*smoothstep(0.,0.04,d)),1.);
    }`)
  for (let layer = 0; layer < 2; layer++) {
    const geo = new PlaneGeometry(7.5, 8.5, 64, 56)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      const fold = 0.094 * Math.sin(x * 2.8 + Math.sin(z)) + 0.049 * Math.cos(x * 5.84 - z)
      const hem = 0.18 * ((x / 3.75) ** 12 + (z / 4.25) ** 14)
      pos.setXYZ(
        i,
        x + 0.04 * Math.sin(z * 3.5),
        0.3 + 0.19 * layer + fold - hem,
        z + 0.1 * Math.sin(x * 2.4),
      )
    }
    geo.computeVertexNormals()
    const cloth = new Mesh(geo, cotton)
    cloth.rotation.y = layer * 0.09
    group.add(cloth)
  }
  const under = shadow(12.6, 12.2, 0.65)
  under.position.set(0.4, 0.025, 0.16)
  group.add(under)
  const spongeGeo = new SphereGeometry(1, 88, 56)
  const vertices = spongeGeo.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i),
      z = vertices.getZ(i),
      y = vertices.getY(i)
    const lumps = Math.sin(x * 14 + z * 9) * Math.sin(y * 14) + Math.cos(y * 26 + x * 29 + z * 11) * 0.36
    const k = 1 + 0.029 * lumps + 0.026 * Math.sin(z * 8 - x * 3)
    vertices.setXYZ(i, x * 2.18 * k, Math.sign(y) * Math.abs(y) ** 0.61 * 1.05 * k, z * 1.99 * k)
  }
  spongeGeo.computeVertexNormals()
  const sponge = new Mesh(
    spongeGeo,
    material(`
    void main(){
      vec2 uv = uv3(local);
      float g = texture2D(grain,uv*0.06).g;
      vec2 a = texture2D(grain,uv*0.017).rg;
      float pores = smoothstep(0.58,0.95,a.r) + 0.58*smoothstep(0.58,0.95,g);
      vec3 c = mix(vec3(0.47,0.20,0.058),vec3(1.0,0.8,0.34),light(n));
      c *= 1. - 0.52*pores + 0.15*(a.g-0.5) + 0.25*(g-0.5);
      gl_FragColor=vec4(c * (0.6+0.4*smoothstep(-0.9,0.,local.y)),1.);
    }`),
  )
  sponge.position.set(0.18, 1.39, 0.2)
  const beneath = shadow(6.1, 5.6, 0.8)
  beneath.position.set(0.65, 0.64, 0.12)
  group.add(beneath, sponge)
  return group
}

function tools(wood: ShaderMaterial) {
  const group = new Group()
  const brass = new MeshStandardMaterial({ color: '#c69863', roughness: 0.36, metalness: 0.33 })
  const wire = new MeshStandardMaterial({ color: '#a19a87', roughness: 0.4, metalness: 0.26 })
  const stain = new MeshStandardMaterial({ color: '#44271a' })
  for (let i = 0; i < 2; i++) {
    const tool = new Group()
    const shaft = lathe(
      i === 0
        ? [
            [0, -5],
            [0.28, -4.86],
            [0.32, -4.7],
            [0.275, -0.15],
            [0.24, 4.1],
            [0, 4.11],
          ]
        : [
            [0, -5.6],
            [0.14, -5.51],
            [0.26, -4.8],
            [0.35, -3.3],
            [0.26, 1.4],
            [0.5, 3.8],
            [0.51, 4.2],
            [0.4, 4.64],
            [0, 4.68],
          ],
      wood,
    )
    shaft.rotation.x = -Math.PI / 2
    if (i === 0) {
      shaft.add(
        lathe(
          [
            [0.25, 3.07],
            [0.27, 3.12],
            [0.27, 4.22],
            [0.12, 4.28],
            [0, 4.28],
          ],
          brass,
        ),
      )
      shaft.add(
        lathe(
          [
            [0.27, 2.73],
            [0.265, 2.87],
          ],
          stain,
        ),
      )
      const path = new CatmullRomCurve3(
        [
          [0, 4.2],
          [0.41, 4.91],
          [0.63, 5.85],
          [0.45, 6.31],
          [-0.34, 6.25],
          [-0.62, 5.97],
          [-0.41, 5.12],
          [0, 4.2],
        ].map(([x, y]) => new Vector3(x, y, 0)),
      )
      shaft.add(new Mesh(new TubeGeometry(path, 44, 0.045, 8, false), wire))
    } else {
      shaft.scale.z = 0.65
    }
    const s = shadow(1.49, 14.6, 0.8)
    s.position.set(0.22, 0.02, 0.23)
    shaft.position.y = 0.33
    tool.add(shaft, s)
    tool.position.set(i * 1.32, 0, i * 0.08)
    tool.rotation.y = 0.46 - i * 0.07
    group.add(tool)
  }
  return group
}

export function makeProps(grain: DataTexture, oak: Texture) {
  const material: Material = (code) =>
    new ShaderMaterial({
      uniforms: { grain: { value: grain }, oak: { value: oak } },
      vertexShader: objectVertex,
      fragmentShader: lit + code,
    })
  const wood = material(`
    void main(){
      vec3 c = texture2D(oak, vec2(local.y*0.045,local.x*0.37+local.z*0.15)).rgb;
      c = c*vec3(1.12,1.19,1.15) + 0.05;
      gl_FragColor=vec4(c*(0.53+0.71*light(n)),1.);
    }`)
  const props = new Group()
  const bowl = washBowl(material, wood)
  bowl.position.set(11.12, 0, -10.1)
  const cloth = clothAndSponge(material)
  cloth.position.set(-13.03, 0, -2.4)
  cloth.rotation.y = -0.45
  const kit = tools(wood)
  kit.position.set(12.86, 0, 4.35)
  props.add(bowl, cloth, kit)
  props.position.y = -2.75
  return props
}

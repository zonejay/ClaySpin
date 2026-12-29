import {
  CatmullRomCurve3,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { boreAt, FLOOR, inner, N, type Clay } from '../model/clay'
import type { OrderId } from '../game/orders'
import { objectVertex } from './material'
import { shadow } from './props'

const plant = '#56602c'

function seed(
  parent: Group,
  color: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const item = new Mesh(new SphereGeometry(1, 28, 16), new MeshStandardMaterial({ color, roughness: 0.58 }))
  item.scale.set(w, h, d)
  item.position.set(x, y, z)
  parent.add(item)
  return item
}

function twig(parent: Group, coords: number[][], size: number, color = plant) {
  const path = new CatmullRomCurve3(coords.map(([x, y, z]) => new Vector3(x, y, z)))
  const stem = new Mesh(new TubeGeometry(path, 16, size, 8, false), new MeshStandardMaterial({ color }))
  parent.add(stem)
}

function flower(parent: Group, c: Clay) {
  // A straight stem clears even a narrow waist. It bends only above the lip.
  for (let i = 0; i <= N; i++) if (inner(c, i / N) < 0.33) return
  if (c.height < 6 || inner(c, 1) > 4.6) return
  const k = Math.min(1, c.height / 16)
  const bloom = new Group()
  const y = c.height
  parent.add(bloom)
  bloom.position.y = y
  bloom.scale.setScalar(k)
  twig(
    parent,
    [
      [0, FLOOR, 0],
      [0, y, 0],
    ],
    0.083 * k,
  )
  twig(
    bloom,
    [
      [0, 0, 0],
      [0, 0.8, 0],
      [0.55, 2.5, 0],
      [1.36, 4.1, 0],
    ],
    0.087,
  )
  twig(
    bloom,
    [
      [0.14, 1.54, 0],
      [-1.18, 2.46, 0],
      [-2.36, 2.98, -0.05],
    ],
    0.044,
  )
  seed(bloom, '#6d823c', -1.44, 2.53, -0.04, 1.2, 0.11, 0.48).rotation.z = -0.46
  seed(bloom, '#829045', 1.8, 2.08, 0.02, 1.5, 0.13, 0.54).rotation.z = 0.33
  seed(bloom, '#445631', 0.12, 1.92, 0.91, 0.42, 0.09, 1.12).rotation.x = -0.2
  const head = new Group()
  head.position.set(1.36, 4.1, 0)
  head.rotation.x = -0.76
  head.rotation.z = -0.22
  bloom.add(head)
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6
    const petal = seed(
      head,
      j % 2 ? '#fffde9' : '#fff3d6',
      Math.sin(a) * 0.86,
      Math.cos(a) * 0.86,
      0,
      0.34,
      0.87,
      0.124,
    )
    petal.rotation.order = 'ZXY'
    petal.rotation.z = -a
    petal.rotation.x = j % 2 ? 0.1 : -0.13
  }
  seed(head, '#d59428', 0, 0, 0.08, 0.49, 0.49, 0.28)
}

function tea(parent: Group, c: Clay) {
  const h = c.height
  const level = h - Math.min(0.84, h * 0.17)
  const radius = boreAt(c, level)
  if (radius < 1.2 || inner(c, 1) < 0.72 * radius || radius > 7.6) return
  const cup = new Mesh(
    new CircleGeometry(radius + 0.028, 144),
    new ShaderMaterial({
      vertexShader: objectVertex,
      side: DoubleSide,
      fragmentShader: `
      varying vec3 world;
      varying vec2 st;
      void main(){
        vec2 p = (st-0.5)*2.;
        float r = length(p);
        vec3 c = mix(vec3(0.59,0.284,0.048),vec3(0.252,0.084,0.014),smoothstep(0.36,1.,r));
        float window = smoothstep(0.17,0.22,-world.x) * smoothstep(-2.72,-2.58,world.x)
          * smoothstep(0.08,0.22,abs(world.x+1.48)) * smoothstep(-0.7,-0.53,-world.z);
        c += window * vec3(0.36,0.34,0.28);
        c += vec3(0.32,0.195,0.032) * smoothstep(0.93,0.994,r);
        gl_FragColor=vec4(c,1.);
      }`,
    }),
  )
  cup.rotation.x = -Math.PI / 2
  cup.position.y = level
  parent.add(cup)
}

function plums(parent: Group, c: Clay) {
  let bound = Infinity
  for (let i = 0; i <= N; i++) {
    const t = i / N
    if (t * c.height >= FLOOR && t * c.height <= 4.8) bound = Math.min(bound, inner(c, t))
  }
  const r = Math.min(1.86, (bound - 0.3) / 2.27, (c.height - FLOOR) * 0.47)
  if (r < 0.73 || inner(c, 1) < 2.05 * r || c.height > 9) return
  for (let j = 0; j < 3; j++) {
    const item = new Group()
    const angle = (j * Math.PI * 2) / 3
    item.position.set(Math.sin(angle) * 1.21 * r, FLOOR + r, Math.cos(angle) * 1.21 * r)
    item.scale.setScalar(r)
    parent.add(item)
    const contact = shadow(2.46, 2.42)
    contact.position.y = -0.99
    item.add(contact)
    seed(item, ['#a7b34e', '#95a338', '#c0c24a'][j], 0, 0, 0, 0.97, 1, 0.96)
    twig(
      item,
      [
        [0, 0.9, 0],
        [0.13, 1.19, 0.08],
      ],
      0.045,
      '#604421',
    )
    if (j !== 0) seed(item, plant, -0.24, 1.13, 0.15, 0.47, 0.052, 0.24).rotation.z = -0.27
  }
}

export class StillLife extends Group {
  arrange(id: OrderId, c: Clay) {
    this.dispose()
    if (id === 'cup') tea(this, c)
    if (id === 'vase') flower(this, c)
    if (id === 'bowl') plums(this, c)
    this.visible = true
    return !!this.children.length
  }
  dispose() {
    this.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        node.material.dispose()
      }
    })
    this.clear()
  }
}

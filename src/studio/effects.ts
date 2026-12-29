import {
  CylinderGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  Vector3,
  type Scene,
} from 'three'
import { clamp, smooth } from '../model/clay'

export class TrimEffects {
  private wire = new Mesh(
    new CylinderGeometry(0.022, 0.022, 1, 8),
    new MeshBasicMaterial({ color: '#fff1c6' }),
  )
  private crumbs = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshStandardMaterial({ color: '#d48b61' }),
    36,
  )
  private timer = 1
  private object = new Object3D()
  private particles = Array.from({ length: 36 }, () => ({
    p: new Vector3(),
    v: new Vector3(),
    age: 2,
  }))
  private head = 0
  constructor(scene: Scene) {
    this.wire.visible = this.crumbs.visible = false
    this.wire.rotation.z = Math.PI / 2
    this.crumbs.frustumCulled = false
    scene.add(this.wire, this.crumbs)
  }
  chip(x: number, y: number, z: number) {
    const chip = this.particles[this.head++ % this.particles.length]
    chip.age = 0
    chip.p.set(x, y, z)
    chip.v.set(Math.random() * 5 - 1, 0.5 + Math.random() * 2, 1 + Math.random() * 3)
    this.crumbs.visible = true
  }
  cut(radius: number) {
    this.wire.scale.y = 2 * radius + 6
    this.timer = 0
    this.wire.visible = true
    this.wire.position.set(0, 0.055, -radius - 1)
  }
  clear() {
    this.wire.visible = this.crumbs.visible = false
    this.particles.forEach((p) => (p.age = 2))
  }
  update(dt: number) {
    if (!this.crumbs.visible && !this.wire.visible) return false
    if (this.wire.visible) {
      this.timer += dt / 0.9
      const r = (this.wire.scale.y - 6) / 2
      this.wire.position.z = (smooth(this.timer) * 2 - 1) * (r + 1)
      this.wire.visible = this.timer < 1
      this.chip((Math.random() - 0.5) * r, 0.1, this.wire.position.z)
    }
    let alive = 0
    for (const chip of this.particles) {
      if (chip.age >= 1.4) continue
      chip.age += dt
      chip.v.y -= dt * 22
      chip.p.addScaledVector(chip.v, dt)
      chip.p.y = Math.max(chip.p.y, 0.048)
      this.object.position.copy(chip.p)
      this.object.rotation.set(chip.age * 5, chip.p.z, chip.p.x)
      this.object.scale.set(0.065, 0.038, 0.09).multiplyScalar(clamp(2.8 - 2 * chip.age))
      this.object.updateMatrix()
      this.crumbs.setMatrixAt(alive++, this.object.matrix)
    }
    this.crumbs.count = alive
    this.crumbs.visible = alive > 0
    this.crumbs.instanceMatrix.needsUpdate = true
    return true
  }
}

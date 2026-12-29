import { expect, it } from 'vitest'
import { Vector3 } from 'three'
import { lump, press, shape } from '../src/model/clay'
import { VesselGeometry } from '../src/model/vessel'

it('从实心到空心再撤销，三角面封闭，朝向和接缝连续', () => {
  const g = new VesselGeometry(96)
  const solid = lump()
  const cup = press(solid, 1)
  for (const clay of [
    solid,
    press(solid, 0.2),
    cup,
    shape(cup, { at: 0.8, vertical: 8, radial: -1.8 }).clay,
    solid,
  ]) {
    g.update(clay)
    const { position, normal } = g.attributes
    const indices = g.index!.array
    const edges = new Map<string, number>()
    const a = new Vector3(),
      b = new Vector3(),
      d = new Vector3(),
      n = new Vector3()
    const last = indices[indices.length - 1]
    let minDot = 1
    for (let i = 0; i < indices.length; i += 3) {
      a.fromBufferAttribute(position, indices[i])
      b.fromBufferAttribute(position, indices[i + 1])
      d.fromBufferAttribute(position, indices[i + 2])
      n.fromBufferAttribute(normal, indices[i])
      const dot = b.sub(a).cross(d.sub(a)).normalize().dot(n)
      minDot = Math.min(dot, minDot)
      const weld = (id: number) => (id && id !== last && id % 97 === 0 ? id - 96 : id)
      for (let j = 0; j < 3; j++) {
        const u = weld(indices[i + j]),
          v = weld(indices[i + ((j + 1) % 3)])
        const key = u < v ? u + '/' + v : v + '/' + u
        edges.set(key, (edges.get(key) ?? 0) + (u < v ? 1 : -1))
      }
    }
    expect(minDot).toBeGreaterThan(0)
    expect([...edges.values()].every((v) => v === 0)).toBe(true)
    expect([...normal.array, ...position.array].every(Number.isFinite)).toBe(true)
    for (let j = 1; j < last; j += 97) {
      expect(a.fromBufferAttribute(normal, j).distanceTo(b.fromBufferAttribute(normal, j + 96))).toBe(0)
    }
    expect(g.boundingBox!.max.y).toBeCloseTo(clay.height)
  }
})

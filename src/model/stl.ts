import { Vector3 } from 'three'
import type { VesselGeometry } from './vessel'

/**
 * Binary STL, millimetres, Z up. Only the vessel's active index buffer is
 * exported. Verify every directed edge has exactly one reverse, including
 * the coincident vertices either side of the texture seam.
 */
export function stl(geometry: VesselGeometry) {
  const index = geometry.index!.array
  const position = geometry.attributes.position
  const count = index.length / 3
  const bytes = new ArrayBuffer(84 + count * 50)
  const data = new DataView(bytes)
  new Uint8Array(bytes, 0, 80).set(new TextEncoder().encode('ClaySpin | mm | Z-up'))
  data.setUint32(80, count, true)
  const edges = new Set<number>()
  const seam = geometry.segments + 1
  const center = index[index.length - 1]
  const weld = (i: number) => (i !== 0 && i !== center && i % seam === 0 ? i - geometry.segments : i)
  const vertices = [new Vector3(), new Vector3(), new Vector3()]
  const normal = new Vector3(),
    delta = new Vector3()
  let offset = 84
  function write(v: Vector3) {
    data.setFloat32(offset, v.x, true)
    data.setFloat32(offset + 4, v.y, true)
    data.setFloat32(offset + 8, v.z, true)
    offset += 12
  }
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = weld(index[i + j]),
        b = weld(index[i + ((j + 1) % 3)])
      if (a === b || edges.has(a * position.count + b)) throw new Error('重叠的网格边')
      edges.add(a * position.count + b)
      vertices[j].set(position.getX(a), -position.getZ(a), position.getY(a)).multiplyScalar(10)
    }
    const [a, b, c] = vertices
    normal.subVectors(b, a).cross(delta.subVectors(c, a))
    if (!Number.isFinite(normal.lengthSq()) || normal.lengthSq() === 0) throw new Error('无效三角面')
    write(normal.normalize())
    write(a)
    write(b)
    write(c)
    offset += 2
  }
  for (const edge of edges) {
    const a = Math.floor(edge / position.count),
      b = edge % position.count
    if (!edges.has(b * position.count + a)) throw new Error('网格未封闭')
  }
  return bytes
}

export function downloadStl(geometry: VesselGeometry, title: string) {
  const blob = new Blob([stl(geometry)], { type: 'model/stl' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = title + '.stl'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}

import { it, expect } from 'vitest'
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { lump, press, shape } from '../src/model/clay'
import { VesselGeometry } from '../src/model/vessel'
import { VesselPicker } from '../src/studio/pick'

it('快速拾取的面、距离和 UV 与全网格一致，包括内壁、口沿和封盖', () => {
  const g = new VesselGeometry(96)
  const mesh = new Mesh(g, new MeshBasicMaterial())
  const picker = new VesselPicker()
  const ray = new Raycaster()
  const solid = lump()
  const pot = press(solid, 1)
  const vase = shape(pot, { vertical: 10, radial: -2.35, at: 0.94 }).clay
  let n = 0,
    candidates = 0,
    total = 0
  for (const clay of [solid, press(solid, 0.45), pot, vase, solid]) {
    g.update(clay)
    mesh.rotation.y += 0.736
    mesh.updateMatrixWorld()
    for (const pitch of [0, 0.012, 0.397, 1.22, Math.PI / 2]) {
      const y = Math.sin(pitch),
        z = Math.cos(pitch)
      for (const [x, h] of [
        [0, 0],
        [0, 0.5],
        [0, 0.98],
        [0.82, 0.91],
        [0.25, 0.106],
        [-1, 0.79],
        [2.51, 0.68],
        [3.61, 0.93],
        [4.01, 0.24],
        [9, 0.47],
      ]) {
        ray.set(new Vector3(x, clay.height * h + 80 * y, 80 * z), new Vector3(0, -y, -z))
        const reference = ray.intersectObject(mesh, false)[0]
        const result = picker.first(mesh, ray)
        expect(result?.faceIndex).toBe(reference?.faceIndex)
        expect(result?.uv).toEqual(reference?.uv)
        expect(result?.distance).toEqual(reference?.distance)
        expect(g.drawRange).toEqual({ start: 0, count: Infinity })
        if (result) n++
        if (pitch > 0) {
          g.rayBands(ray.ray, (_, len) => {
            candidates += len
          })
          total += g.index!.count
        }
      }
    }
  }
  expect(n).toBeGreaterThan(100)
  expect(candidates / total).toBeLessThan(0.12)
  g.dispose()
  mesh.material.dispose()
}, 15000)

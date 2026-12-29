import { Matrix4, Ray, type Intersection, type Mesh, type Raycaster } from 'three'
import type { VesselGeometry } from '../model/vessel'

/** Use the original triangles for UVs, occlusion, normals and inside/outside
 * selection. Only the candidate strips are narrowed before Three's raycast. */
export class VesselPicker {
  private local = new Ray()
  private inverse = new Matrix4()
  private hits: Intersection[] = []

  first(mesh: Mesh<VesselGeometry>, raycaster: Raycaster) {
    const geometry = mesh.geometry
    this.hits.length = 0
    this.local.copy(raycaster.ray).applyMatrix4(this.inverse.copy(mesh.matrixWorld).invert())
    const { start, count } = geometry.drawRange
    try {
      geometry.rayBands(this.local, (offset, length) => {
        geometry.setDrawRange(offset, length)
        mesh.raycast(raycaster, this.hits)
      })
    } finally {
      geometry.setDrawRange(start, count)
    }
    let first: Intersection | undefined
    for (const hit of this.hits) if (!first || hit.distance < first.distance) first = hit
    return first
  }
}

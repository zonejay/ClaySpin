import { Group, Mesh, type DataTexture } from 'three'
import { VesselGeometry } from '../model/vessel'
import type { Piece } from '../game/piece'
import { ClayMaterial } from './material'
import { GlazeMap } from './paint'
import { shadow } from './props'

/** A small tabletop replica with its own UV map, independent of the active piece. */
export class Display extends Group {
  private glaze = new GlazeMap()
  private piece: Mesh<VesselGeometry, ClayMaterial>
  private shade = shadow(1, 1, 0.74)
  constructor(grain: DataTexture, source: ClayMaterial) {
    super()
    this.position.set(-9.45, 0.012, -11.7)
    const material = new ClayMaterial(grain)
    const u = material.uniforms
    u.eye = source.uniforms.eye
    u.glaze.value = this.glaze
    u.painted.value = u.fired.value = u.dry.value = 1
    this.piece = new Mesh(new VesselGeometry(64), material)
    this.add(this.piece, this.shade)
    this.visible = false
  }
  place(art?: Piece) {
    this.visible = !!art
    if (!art) return
    const c = art.clay
    const scale = Math.min(5.5 / c.height, 2.65 / Math.max(...c.radius))
    this.piece.scale.setScalar(scale)
    this.piece.material.uniforms.body.value = art.body ?? 0
    this.piece.material.update(c)
    this.piece.geometry.update(c)
    this.glaze.setLayer(art.layer)
    const width = c.radius[0] * scale
    this.shade.position.set(0.57, 0.01, 0.02)
    this.shade.scale.set(3 * width + 1.5, 3 * width + 0.3, 1)
  }
  dispose() {
    this.glaze.dispose()
  }
}

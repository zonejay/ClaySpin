import { DataTexture, LinearFilter, RepeatWrapping } from 'three'
import { glazes, ROWS, WIDTH, type PaintPoint } from '../model/glaze'
import type { Point, Studio } from './studio'

const palette = new Uint32Array(
  new Uint8Array([
    0,
    0,
    0,
    0,
    ...glazes.flatMap((g) => {
      const rgb = parseInt(g.color.slice(1), 16)
      return [rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255]
    }),
  ]).buffer,
)

export class GlazeMap extends DataTexture {
  private readonly pixels: Uint32Array
  constructor() {
    const bytes = new Uint8Array(WIDTH * ROWS * 2 * 4)
    super(bytes, WIDTH, ROWS * 2)
    this.pixels = new Uint32Array(bytes.buffer)
    this.magFilter = this.minFilter = LinearFilter
    this.wrapS = RepeatWrapping
    this.needsUpdate = true
  }
  setLayer(layer: Uint8Array) {
    for (let i = 0; i < layer.length; i++) this.pixels[i] = palette[layer[i]]
    this.needsUpdate = true
  }
}

export function paintHit(studio: Studio, p: Point): PaintPoint | undefined {
  const hit = studio.pick(p)
  if (!hit?.uv || !hit.face) return
  const surface = studio.clay.geometry.attributes.surface
  return { u: hit.uv.x, t: hit.uv.y, inside: surface.getX(hit.face.a) > 0.5 }
}

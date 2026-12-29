import { OrthographicCamera, Vector2 } from 'three'
import type { Clay } from '../model/clay'
import type { Studio } from './studio'

/** Isolate the actual mesh, using the current azimuth and elevation.
 * The square framing is independent of viewport, zoom and all UI layers. */
export function portrait(studio: Studio, c: Clay, size: number) {
  const { renderer, pitch, clay, canvas } = studio
  const target = document.createElement('canvas')
  target.width = target.height = size
  const ctx = target.getContext('2d')!
  const backdrop = ctx.createRadialGradient(
    size * 0.27,
    size * 0.18,
    0,
    size * 0.45,
    size * 0.45,
    size * 0.92,
  )
  backdrop.addColorStop(0, '#fff8e9')
  backdrop.addColorStop(1, '#cbb291')
  ctx.fillStyle = backdrop
  ctx.fillRect(0, 0, size, size)
  const width = 2 * Math.max(...c.radius)
  const h = c.height * Math.cos(pitch)
  const span = Math.max(width, h + width * Math.sin(pitch)) * 1.27
  const scale = size / span
  ctx.save()
  ctx.translate(size / 2 + size * 0.033, size / 2 + (h * scale) / 2)
  ctx.scale(c.radius[0] * 1.45 * scale, Math.max(0.1, Math.sin(pitch)) * c.radius[0] * 1.25 * scale)
  const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.1)
  contact.addColorStop(0, '#3e220fb0')
  contact.addColorStop(0.6, '#47271a74')
  contact.addColorStop(1, '#552a1300')
  ctx.fillStyle = contact
  ctx.fillRect(-2, -2, 4, 4)
  ctx.restore()
  const half = span / 2
  const camera = new OrthographicCamera(-half, half, half, -half, 0.1, 250)
  camera.position.set(0, 80 * Math.sin(pitch) + c.height / 2, 80 * Math.cos(pitch))
  camera.lookAt(0, c.height / 2, 0)
  const previous = renderer.getSize(new Vector2()),
    ratio = renderer.getPixelRatio()
  try {
    renderer.setDrawingBufferSize(size, size, 1)
    clay.updateWorldMatrix(true, false)
    renderer.render(clay, camera)
    ctx.drawImage(canvas, 0, 0)
  } finally {
    renderer.setDrawingBufferSize(previous.x, previous.y, ratio)
    studio.render()
  }
  return target
}

export function downloadPortrait(studio: Studio, c: Clay, name: string) {
  const link = document.createElement('a')
  link.download = (name.trim() || '泥间') + '.png'
  link.href = portrait(studio, c, 1440).toDataURL('image/png')
  link.click()
}

import { expect, it } from 'vitest'
import { N, press, shape } from '../src/model/clay'
import { clayFor, type OrderId } from '../src/game/orders'
import { StillLife } from '../src/studio/stillLife'

it('三种成品展示按内腔适配，极端窄口不放摆件', () => {
  const scene = new StillLife()
  for (const id of ['cup', 'bowl', 'vase'] as OrderId[]) {
    const c = press(clayFor(id), 1)
    const vessel = id === 'vase' ? shape(c, { at: 1, vertical: 10, radial: -2.7 }).clay : c
    expect(scene.arrange(id, vessel)).toBe(true)
    vessel.wall[N] = vessel.radius[N] - 0.17
    expect(scene.arrange(id, vessel)).toBe(false)
  }
  scene.dispose()
})

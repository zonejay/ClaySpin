import { expect, it } from 'vitest'
import { newPiece } from '../src/game/piece'
import { guidance } from '../src/game/guidance'
import { press } from '../src/model/clay'
it('引导依赖真实进度而不是时间', () => {
  const p = newPiece()
  const guide = () => guidance(p, 'throw', 'sponge', 'dip')
  expect(guide()).toContain('泥团顶部')
  p.clay = press(p.clay, 0.5)
  expect(guide()).toContain('再向下压')
  p.clay = press(p.clay, 0.5)
  expect(guide()).toContain('提拉')
  p.pulled = true
  expect(guide()).toContain('口沿')
  p.shaped = true
  expect(guide()).toContain('修坯')
  expect(guidance(p, 'glaze', 'sponge', 'dip')).toContain('浸釉')
})

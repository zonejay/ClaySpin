import { expect, it } from 'vitest'
import { History } from '../src/game/history'
import { lump, press, shape } from '../src/model/clay'

it('长拖动只记录最终状态，撤销后编辑清除重做，保留 50 步', () => {
  const start = press(lump(), 1)
  const timeline = new History(start)
  let preview = start
  for (let i = 1; i <= 100; i++) {
    preview = shape(timeline.current, { at: 1, vertical: i / 50, radial: 0 }).clay
  }
  timeline.commit(preview)
  expect(timeline.undo()).toEqual(start)
  expect(timeline.canUndo).toBe(false)
  expect(timeline.redo()).toEqual(preview)
  timeline.undo()
  timeline.commit(lump())
  expect(timeline.canRedo).toBe(false)
  for (let i = 0; i < 55; i++) timeline.commit(lump(i + 1))
  for (let i = 0; i < 50; i++) timeline.undo()
  expect(timeline.current.height).toBe(5)
  expect(timeline.canUndo).toBe(false)
})

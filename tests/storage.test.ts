import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { newPiece } from '../src/game/piece'
import { press } from '../src/model/clay'
import { dip } from '../src/model/glaze'
import { Vault, valid, type Artwork } from '../src/game/storage'

function finished(): Artwork {
  const piece = newPiece()
  piece.clay = press(piece.clay, 1)
  piece.layer = dip(piece.layer, piece.clay.height, 0.2, 2)
  return {
    piece,
    name: '春水',
    stage: 'admire',
    version: 1,
    savedAt: Date.now(),
    delivered: false,
    thumbnail: 'png',
  }
}

it('先收藏再并发交付，刷新后保存形状、釉色和唯一的奖励', async () => {
  const db = await Vault.open('save')
  const other = await Vault.open('save')
  const art = finished()
  await db.draft(art)
  expect((await db.save(art, false)).paid).toBe(0)
  const earned = await Promise.all([db.save(art, true), other.save(art, true)])
  expect(earned.filter((x) => x.paid)).toHaveLength(1)
  db.close()
  other.close()
  const reopened = await Vault.open('save')
  const { draft, profile, gallery } = await reopened.load()
  expect(draft).toEqual(art)
  expect(gallery).toEqual([{ ...art, delivered: true }])
  expect(profile.coins).toBe(earned[0].paid + earned[1].paid)
  expect(profile.owned).toContain(4)
  expect((await reopened.save(art, true)).paid).toBe(0)
  reopened.close()
})
it('兑换检查余额且不重复扣款，自由创作不给金币', async () => {
  const db = await Vault.open('redeem')
  const free = finished()
  free.piece.orderId = 'free'
  expect((await db.save(free, true)).paid).toBe(0)
  expect((await db.buy(5)).owned).not.toContain(5)
  for (let i = 0; i < 10; i++) await db.save(finished(), true)
  const start = (await db.load()).profile.coins
  await Promise.all([db.buy(5), db.buy(5)])
  const end = await db.buy(6)
  expect(end.coins).toBe(start - 110)
  expect(end.owned).toEqual([1, 2, 3, 4, 5, 6])
  db.close()
})
it('不载入损坏或版本未知的模型', () => {
  const art = finished()
  expect(valid(art)).toBe(true)
  art.piece.clay.radius[30] = NaN
  expect(valid(art)).toBe(false)
  expect(valid({ ...finished(), version: 0 as 1 })).toBe(false)
})

it('忽略破损的内腔、釉层和非字符串名称，正常作品仍可打开', async () => {
  const intact = finished()
  const wrongWall = finished()
  wrongWall.piece.clay.wall[45] = 100
  const wrongColor = finished()
  wrongColor.piece.layer[837] = 255
  expect(valid(wrongWall)).toBe(false)
  expect(valid(wrongColor)).toBe(false)
  expect(valid({ ...intact, name: null as unknown as string })).toBe(false)
  const db = await Vault.open('partial-recovery')
  for (const art of [wrongWall, intact, wrongColor]) await db.save(art, false)
  const state = await db.load()
  expect(state.gallery).toEqual([intact])
  db.close()
})

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { MIN_WALL, N } from '../model/clay'
import { materials } from './materials'
import { glazes, ROWS, WIDTH, type Pigment } from '../model/glaze'
import { rules, score } from './scoring'
import type { Piece, Stage } from './piece'

export interface Draft {
  version: 1
  editedAt?: number
  piece: Piece
  stage: Stage
  name: string
}

export interface Artwork extends Draft {
  stage: 'admire'
  thumbnail: string
  savedAt: number
  delivered: boolean
}

export interface Profile {
  coins: number
  owned: number[]
}
export const starter = (): Profile => ({ coins: 0, owned: [1, 2, 3] })

interface StudioDB extends DBSchema {
  session: { key: 'draft'; value: Draft }
  gallery: { key: string; value: Artwork }
  wallet: { key: 'me'; value: Profile }
}

// Reject incomplete records before a broken ring reaches the GPU or enters
// the undo history. One malformed gallery entry must not block the others.
export function valid(d: Draft) {
  const piece = d?.piece
  const c = piece?.clay
  if (d?.version !== 1 || typeof d.name !== 'string' || !piece || !c) return false
  if (d.editedAt !== undefined && (!Number.isSafeInteger(d.editedAt) || d.editedAt < 0)) return false
  if (!piece.id || typeof piece.id !== 'string' || !['cup', 'vase', 'bowl', 'free'].includes(piece.orderId))
    return false
  if (!['throw', 'trim', 'bisque', 'glaze', 'kiln', 'reveal', 'admire'].includes(d.stage)) return false
  if (piece.body !== undefined && (!Number.isInteger(piece.body) || !materials[piece.body])) return false
  if (
    !Number.isFinite(c.mass) ||
    c.mass <= 0 ||
    !Number.isFinite(c.height) ||
    c.height < 2.5 ||
    c.height > 29
  )
    return false
  if (
    !Number.isFinite(c.opening) ||
    c.opening < 0 ||
    c.opening > 1 ||
    (d.stage !== 'throw' && c.opening !== 1)
  )
    return false
  if (
    ![c.radius, c.wall, c.grooves, c.polish].every(
      (a) => a instanceof Float64Array && a.length === N + 1 && a.every(Number.isFinite),
    )
  )
    return false
  for (let i = 0; i <= N; i++) {
    if (c.radius[i] < 0.56 || c.radius[i] > 12 || c.wall[i] >= c.radius[i]) return false
    if (c.grooves[i] < 0 || c.wall[i] - c.grooves[i] < MIN_WALL - 1e-9 || c.polish[i] < 0 || c.polish[i] > 1)
      return false
  }
  if (!(piece.layer instanceof Uint8Array) || piece.layer.length !== WIDTH * ROWS * 2) return false
  for (const color of piece.layer) if (color > glazes.length) return false
  return true
}

function profileFor(data?: Profile): Profile {
  if (!data) return starter()
  const owned = new Set(starter().owned)
  if (Array.isArray(data.owned)) {
    for (const id of data.owned) if (Number.isInteger(id) && glazes[id - 1]) owned.add(id)
  }
  return { coins: Number.isSafeInteger(data.coins) && data.coins > 0 ? data.coins : 0, owned: [...owned] }
}

export function archive(profile: Profile, art: Artwork, prior: Artwork | undefined, deliver: boolean) {
  const result = deliver && !prior?.delivered ? score(art.piece) : null
  const owned = [...profile.owned]
  if (result && !owned.includes(rules.firstGlaze)) owned.push(rules.firstGlaze)
  return {
    profile: { owned, coins: profile.coins + (result?.reward ?? 0) },
    art: { ...art, delivered: !!(result || prior?.delivered) },
    paid: result?.reward ?? 0,
  }
}

export function redeem(profile: Profile, id: Pigment): Profile {
  const price = glazes[id - 1].cost
  if (!price || profile.coins < price || profile.owned.includes(id)) return profile
  return { owned: [...profile.owned, id], coins: profile.coins - price }
}

export class Vault {
  private constructor(private db: IDBPDatabase<StudioDB>) {}
  static async open(name = 'clayspin') {
    const db = await openDB<StudioDB>(name, 1, {
      upgrade(store) {
        store.createObjectStore('session')
        store.createObjectStore('gallery')
        store.createObjectStore('wallet')
      },
    })
    return new Vault(db)
  }
  close() {
    this.db.close()
  }
  draft(data: Draft) {
    return this.db.put('session', data, 'draft')
  }

  async load() {
    const [draft, gallery, profile] = await Promise.all([
      this.db.get('session', 'draft'),
      this.db.getAll('gallery'),
      this.db.get('wallet', 'me'),
    ])
    const intact = gallery.filter(
      (art) =>
        valid(art) &&
        art.stage === 'admire' &&
        typeof art.thumbnail === 'string' &&
        typeof art.delivered === 'boolean' &&
        Number.isFinite(art.savedAt),
    )
    return { draft, gallery: intact.sort((a, b) => b.savedAt - a.savedAt), profile: profileFor(profile) }
  }

  // Serialize the read, award and archive in one IndexedDB transaction.
  // Two tabs delivering the same ID can only pay out once.
  async save(art: Artwork, deliver: boolean) {
    const tx = this.db.transaction(['gallery', 'wallet'], 'readwrite')
    const gallery = tx.objectStore('gallery')
    const wallet = tx.objectStore('wallet')
    const [profile, prior] = await Promise.all([wallet.get('me'), gallery.get(art.piece.id)])
    const result = archive(profileFor(profile), art, prior, deliver)
    await Promise.all([gallery.put(result.art, art.piece.id), wallet.put(result.profile, 'me'), tx.done])
    return result
  }
  async buy(id: Pigment) {
    const tx = this.db.transaction('wallet', 'readwrite')
    const profile = redeem(profileFor(await tx.store.get('me')), id)
    await Promise.all([tx.store.put(profile, 'me'), tx.done])
    return profile
  }
}

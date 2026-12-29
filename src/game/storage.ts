import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { N } from '../model/clay'
import { glazes, ROWS, WIDTH, type Pigment } from '../model/glaze'
import { rules, score } from './scoring'
import type { Piece, Stage } from './piece'

export interface Draft {
  version: 1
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
export const starter = (): Profile => ({coins: 0, owned: [1,2,3]})

interface StudioDB extends DBSchema {
  session: { key: 'draft'; value: Draft }
  gallery: { key: string; value: Artwork }
  wallet: { key: 'me'; value: Profile }
}

export function valid(d: Draft) {
  const c = d?.piece?.clay
  return d?.version === 1 && typeof d.piece?.id === 'string'
    && ['cup','vase','bowl','free'].includes(d.piece.orderId)
    && ['throw','trim','bisque','glaze','kiln','reveal','admire'].includes(d.stage)
    && c?.height >= 2.5 && c.height <= 29 && c.opening >= 0 && c.opening <= 1
    && (d.stage === 'throw' || c.opening === 1)
    && [c.radius, c.wall, c.polish, c.grooves].every(a => a instanceof Float64Array && a.length === N+1 && a.every(Number.isFinite))
    && d.piece.layer instanceof Uint8Array && d.piece.layer.length === WIDTH * ROWS * 2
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
  const price = glazes[id-1].cost
  if (!price || profile.coins < price || profile.owned.includes(id)) return profile
  return { owned: [...profile.owned,id], coins: profile.coins - price }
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
  close() { this.db.close() }
  draft(data: Draft) { return this.db.put('session', data, 'draft') }

  async load() {
    const [draft, gallery, profile] = await Promise.all([
      this.db.get('session','draft'), this.db.getAll('gallery'), this.db.get('wallet','me'),
    ])
    return { draft, gallery: gallery.filter(valid).sort((a,b) => b.savedAt-a.savedAt), profile: profile ?? starter() }
  }

  // Serialize the read, award and archive in one IndexedDB transaction.
  // Two tabs delivering the same ID can only pay out once.
  async save(art: Artwork, deliver: boolean) {
    const tx = this.db.transaction(['gallery','wallet'], 'readwrite')
    const gallery = tx.objectStore('gallery')
    const wallet = tx.objectStore('wallet')
    const [profile, prior] = await Promise.all([wallet.get('me'), gallery.get(art.piece.id)])
    const result = archive(profile ?? starter(), art, prior, deliver)
    await Promise.all([gallery.put(result.art, art.piece.id), wallet.put(result.profile, 'me'), tx.done])
    return result
  }
  async buy(id: Pigment) {
    const tx = this.db.transaction('wallet','readwrite')
    const profile = redeem(await tx.store.get('me') ?? starter(), id)
    await Promise.all([tx.store.put(profile, 'me'), tx.done])
    return profile
  }
}

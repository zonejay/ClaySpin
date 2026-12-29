import { N } from '../model/clay'
import { blank, ROWS, WIDTH } from '../model/glaze'
import { valid, type Draft } from './storage'

const key = 'clayspin:pending'

// A navigation can abort a queued IndexedDB write. Only serialize when
// leaving with an unfinished edit, never on pointer move or release.
export function backUpDraft(draft: Draft) {
  try {
    const { piece } = draft
    const { clay, layer } = piece
    const rings = {
      ...clay,
      radius: [...clay.radius],
      wall: [...clay.wall],
      grooves: [...clay.grooves],
      polish: [...clay.polish],
    }
    const data = { ...piece, clay: rings, layer: layer.some(Boolean) ? Array.from(layer) : null }
    sessionStorage.setItem(key, JSON.stringify({ ...draft, piece: data }))
  } catch {
    // Storage may be full or disabled. The main IndexedDB write can still finish.
  }
}

export function takeNewerDraft(since: number) {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return
    sessionStorage.removeItem(key)
    const draft = JSON.parse(raw)
    // Another tab may already have edited the shared draft.
    if (!Number.isSafeInteger(draft.editedAt) || draft.editedAt <= since) return
    const { clay, layer } = draft.piece
    for (const field of ['radius', 'wall', 'grooves', 'polish']) {
      const values = clay[field]
      if (!Array.isArray(values) || values.length !== N + 1 || !values.every(Number.isFinite)) return
      clay[field] = Float64Array.from(values)
    }
    if (layer === null) draft.piece.layer = blank()
    else {
      if (!Array.isArray(layer) || layer.length !== WIDTH * ROWS * 2) return
      if (!layer.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) return
      draft.piece.layer = Uint8Array.from(layer)
    }
    if (valid(draft)) return draft as Draft
  } catch {
    // A malformed or inaccessible backup must not hide a good database record.
  }
}

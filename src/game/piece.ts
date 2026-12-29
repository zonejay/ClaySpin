import { blank } from '../model/glaze'
import { lump } from '../model/clay'

export type Stage = 'throw' | 'trim' | 'bisque' | 'glaze' | 'kiln' | 'reveal' | 'admire'
export type TrimTool = 'sponge' | 'knife'

export function newPiece() {
  return { clay: lump(), cut: false, layer: blank() }
}
export type Piece = ReturnType<typeof newPiece>

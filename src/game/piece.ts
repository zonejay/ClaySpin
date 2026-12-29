import type { Body } from './materials'
import { blank } from '../model/glaze'
import { clayFor, type OrderId } from './orders'

export type Stage = 'throw' | 'trim' | 'bisque' | 'glaze' | 'kiln' | 'reveal' | 'admire'
export type TrimTool = 'sponge' | 'knife'

export function newPiece(orderId: OrderId = 'cup') {
  const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  return {
    id,
    orderId,
    body: 0 as Body,
    clay: clayFor(orderId),
    pulled: false,
    shaped: false,
    cut: false,
    layer: blank(),
  }
}
export type Piece = ReturnType<typeof newPiece>

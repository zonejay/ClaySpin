import type { PaintTool } from '../model/glaze'
import type { Piece, Stage, TrimTool } from './piece'
import { findOrder } from './orders'

export function guidance(piece: Piece, stage: Stage, trim: TrimTool, paint: PaintTool) {
  if (stage === 'trim') {
    if (piece.cut) return '切底完成，点「定型」开始素烧'
    return trim === 'knife' ? '按住泥壁，刻下一圈环纹' : '沿泥壁抹一抹，磨平手印'
  }
  if (stage === 'glaze') {
    if (paint === 'erase') return '在器壁上擦去多余釉色'
    if (paint === 'brush') return '按住画一圈，停转可画细节'
    return piece.layer.some(Boolean) ? '试试叠色，或点「入窑」烧制' : '按住泥壁，向下拖动浸釉'
  }
  if (stage !== 'throw') return ''
  if (!piece.clay.opening) return '按住泥团顶部，向下压出一个窝'
  if (piece.clay.opening < 1) return '再向下压一点，打开内腔'
  if (!piece.pulled) return '捏住泥壁，慢慢向上提拉'
  if (!piece.shaped) {
    const target = findOrder(piece.orderId)
    return target?.id === 'vase' ? '捏住最上沿，向内收出瓶口' : '捏住口沿，轻轻向外带'
  }
  return '满意了就点「修坯」，也可以继续捏'
}

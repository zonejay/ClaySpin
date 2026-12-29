import { computed, useTemplateRef, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { dimensions, lump, press, shape } from '../model/clay'
import { Controls, displacement } from '../studio/controls'
import { Studio, type Point, type View } from '../studio/studio'
import { History } from './history'

function newPiece() { return { clay: lump() } }
export type Piece = ReturnType<typeof newPiece>

export function useWorkshop() {
  const canvas = useTemplateRef<HTMLCanvasElement>("canvas")
  const failed = ref(false)
  const spinning = ref(true)
  const contact = shallowRef<Point>()
  const limited = ref(false)
  const hint = ref(true)
  const anchor = ref(340)
  const past = ref(false), future = ref(false)
  const work = shallowRef(newPiece())
  const dims = computed(() => dimensions(work.value.clay))
  const history = new History(work.value)
  let studio: Studio
  let controls: Controls
  let changed = false
  let preview = work.value

  function show(piece: Piece) {
    work.value = preview = piece
    studio.display(piece.clay)
    studio.fitClay(piece.clay)
    past.value = history.canUndo
    future.value = history.canRedo
  }

  function undo() { controls.clear(); show(history.undo()) }
  function redo() { controls.clear(); show(history.redo()) }
  function reset() {
    controls.clear()
    history.commit(newPiece())
    show(history.current)
    view('home')
  }

  function view(mode: View) {
    controls.clear()
    studio.view(mode)
  }

  function toggleWheel() {
    spinning.value = studio.spinning = !spinning.value
  }

  function keys(e: KeyboardEvent) {
    if (e.target instanceof HTMLInputElement) return
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      if (e.shiftKey || e.key.toLowerCase() === 'y') redo()
      else undo()
    } else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      toggleWheel()
    }
  }

  function init() {
    studio = new Studio(canvas.value!, work.value.clay)
    controls = new Controls(studio, {
      clay: () => work.value.clay,
      start(p) {
        contact.value = p
        changed = limited.value = false
        return true
      },
      move(grip, p) {
        contact.value = p
        const c = work.value.clay
        if (!changed && Math.hypot(p.x - grip.x, p.y - grip.y) < 2) return
        if (c.opening < 1) {
          const depth = (p.y - grip.y) / Math.min(110, grip.scale * 2.15)
          if (depth <= 0 && !changed) return
          preview = { ...work.value, clay: press(c, depth) }
        } else {
          const result = shape(c, displacement(grip, p))
          limited.value = result.limited
          preview = { ...work.value, clay: result.clay }
        }
        changed = true
        studio.display(preview.clay)
      },
      end() {
        if (changed) {
          history.commit(preview)
          show(preview)
        }
        contact.value = undefined
        limited.value = changed = false
      },
    })
    studio.onFrame = () => {
      anchor.value = Math.round(studio.project(0, preview.clay.height).y)
    }
    window.addEventListener('keydown', keys)
  }

  onMounted(() => {
    try { init() }
    catch (error) { console.error(error); failed.value = true }
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', keys)
    controls?.dispose()
    studio?.dispose()
  })

  return { failed, work, dims, contact, spinning, limited, past, future, anchor, hint,
    toggleWheel, view, undo, redo, reset }
}

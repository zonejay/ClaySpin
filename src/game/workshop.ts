import { computed, useTemplateRef, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { dimensions, clamp, press, shape, sample } from '../model/clay'
import { Controls, displacement, type Contact } from '../studio/controls'
import { Studio, type Point, type View } from '../studio/studio'
import { History } from './history'
import { nextStage, progress, temperature } from './firing'

import { usePainter } from './painter'
import { carve, sponge } from '../model/trim'
import { newPiece, type Piece, type Stage, type TrimTool } from './piece'

export function useWorkshop() {
  const canvas = useTemplateRef<HTMLCanvasElement>("canvas")
  const failed = ref(false)
  const stage = ref<Stage>('throw')
  const trimTool = ref<TrimTool>('sponge')
  const spinning = ref(true)
  const contact = shallowRef<Point>()
  const limited = ref(false)
  const hint = ref(true)
  const anchor = ref(340)
  const past = ref(false), future = ref(false)
  const work = shallowRef(newPiece())
  const painter = usePainter(work)
  const dims = computed(() => dimensions(work.value.clay))
  let history = new History(work.value)
  let studio: Studio
  let controls: Controls
  let changed = false
  let preview = work.value
  let knife: Contact | undefined
  let knifeAge = 0, lastAt = 0
  const heat = ref(0)
  let elapsed = 0

  function skip() {
    if (stage.value === 'bisque' || stage.value === 'kiln') enter(nextStage(stage.value))
  }

  function enter(next: Stage) {
    controls.clear()
    studio.effects.clear()
    stage.value = next
    const mode = next === 'admire' ? 'admire' : (next === 'kiln' || next === 'reveal') ? 'kiln' : 'wheel'
    studio.present(work.value.clay, mode)
    if (next === 'kiln') studio.view('home')
    elapsed = heat.value = 0
    if (next === 'glaze') {
      history = new History(work.value)
      past.value = future.value = false
    }
    studio.clay.material.uniforms.painted.value = ['glaze','kiln','reveal','admire'].includes(next) ? 1 : 0
    studio.clay.material.uniforms.dry.value = ['throw','trim','bisque'].includes(next) ? 0 : 1
    studio.invalidate()
  }

  function restart() {
    controls.clear()
    history = new History(newPiece())
    show(history.current)
    view('home')
    enter('throw')
  }

  function cut() {
    controls.clear()
    if (work.value.cut) return
    studio.effects.cut(work.value.clay.radius[0])
    history.commit({ ...work.value, cut: true })
    show(history.current)
  }

  function trim(grip: Contact, p: Point) {
    const c = work.value.clay
    if (trimTool.value === 'sponge') {
      const at = clamp(grip.at + displacement(grip, p).vertical / c.height)
      preview = { ...work.value, clay: sponge(preview.clay, lastAt, at) }
      lastAt = at
    } else {
      preview = { ...work.value, clay: carve(c, grip.at, knifeAge) }
      const r = sample(c.radius, grip.at)
      const x = clamp((grip.x - studio.project(0,0).x) / grip.scale, -r, r)
      studio.effects.chip(x, grip.at * c.height, Math.sqrt(Math.max(0, r*r - x*x)))
    }
    changed = true
    studio.display(preview.clay)
  }

  function draw(layer?: Uint8Array) {
    if (!layer) return
    preview = { ...work.value, layer }
    studio.glaze.setLayer(layer)
    studio.invalidate()
    changed = true
  }

  function show(piece: Piece) {
    work.value = preview = piece
    studio.display(piece.clay)
    studio.glaze.setLayer(piece.layer)
    studio.fitClay(piece.clay)
    past.value = history.canUndo
    future.value = history.canRedo
  }

  function undo() {
    controls.clear()
    studio.effects.clear()
    show(history.undo())
    if (work.value.clay.opening < 1) enter('throw')
  }
  function redo() { controls.clear(); show(history.redo()) }
  function reset() {
    controls.clear()
    enter('throw')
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
    if (!['throw','trim','glaze'].includes(stage.value)) return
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
        if (!['throw','trim','glaze'].includes(stage.value)) return false
        contact.value = p
        changed = limited.value = false
        if (stage.value === 'glaze') {
          painter.begin(studio, p)
          draw(painter.draw(studio, p, p))
        }
        if (stage.value === 'trim') {
          lastAt = p.at
          if (trimTool.value === 'knife') {
            knife = p
            knifeAge = 0
            if (!spinning.value) toggleWheel()
          }
          trim(p, p)
        }
        return true
      },
      move(grip, p) {
        contact.value = p
        if (stage.value === 'glaze') {
          draw(painter.draw(studio, grip, p))
          return
        }
        if (stage.value === 'trim') {
          if (!knife) trim(grip, p)
          return
        }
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
        painter.end()
        knife = undefined
        if (changed) {
          history.commit(preview)
          show(preview)
        }
        contact.value = undefined
        limited.value = changed = false
      },
    })
    studio.onFrame = (_, dt) => {
      if (stage.value === 'glaze') draw(painter.tick(studio))
      if (stage.value === 'bisque' || stage.value === 'kiln') {
        elapsed += dt
        heat.value = progress(stage.value, elapsed)
        if (stage.value === 'bisque') studio.clay.material.uniforms.dry.value = heat.value
        if (stage.value === 'kiln') studio.clay.material.uniforms.glow.value = temperature(heat.value)
        studio.invalidate()
        if (heat.value === 1) skip()
      }
      if (knife && knifeAge < 1.12) {
        knifeAge += dt
        trim(knife, knife)
      }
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

  return { ...painter, restart, heat, skip, stage, enter, cut, trimTool, failed, work, dims, contact, spinning, limited, past, future, anchor, hint,
    toggleWheel, view, undo, redo, reset }
}

import { computed, watch, useTemplateRef, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { dimensions, clamp, press, shape, sample } from '../model/clay'
import { Controls, displacement, type Contact } from '../studio/controls'
import { Studio, type Point, type Projection, type View } from '../studio/studio'
import type { Body } from './materials'
import { History } from './history'
import { nextStage, progress, temperature } from './firing'

import { guidance } from './guidance'
import { WorkshopSound, preference, remember } from '../studio/sound'
import { useCollection } from './collection'
import { flow, type Pigment } from '../model/glaze'
import { downloadStl } from '../model/stl'
import { downloadPortrait, portrait } from '../studio/portrait'
import type { Artwork, Draft } from './storage'
import { compare, score } from './scoring'
import { orders, findOrder, type OrderId } from './orders'
import { usePainter } from './painter'
import { carve, sponge } from '../model/trim'
import { newPiece, type Piece, type Stage, type TrimTool } from './piece'

export function useWorkshop(practice?: Piece) {
  const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
  const failed = ref(false)
  const decorated = ref(false)
  const canDecorate = ref(false)
  function toggleDecoration() {
    decorated.value = studio.decoration.visible = !decorated.value
    studio.invalidate()
  }
  const stage = ref<Stage>('throw')
  const trimTool = ref<TrimTool>('sponge')
  const spinning = ref(true)
  const contact = shallowRef<Point>()
  const limited = ref(false)
  const hint = ref(preference('guide', true))
  const helping = ref(false)
  const caption = ref(200)
  const touching = ref(false)
  const feedback = computed(() => {
    const p = contact.value
    if (!p) return
    // A captured finger can travel past the viewport. Keep the marker on
    // the finger, but make room for feedback below it near the top edge.
    const offset = p.y < Math.min(230, innerHeight * 0.4) ? 52 : -88
    return { '--hint-x': touching.value ? '50%' : p.x + 'px', '--hint-y': p.y + offset + 'px' }
  })
  function guide(on: boolean) {
    hint.value = on
    remember('guide', on)
    helping.value = false
  }
  const anchor = ref(340)
  const past = ref(false),
    future = ref(false)
  const work = shallowRef(practice ?? newPiece())
  const choosingClay = ref(false)
  function changeClay(body: Body) {
    choosingClay.value = false
    if (body === work.value.body) return
    controls.clear()
    history.commit({ ...work.value, body })
    show(history.current)
  }
  const order = computed(() => findOrder(work.value.orderId))
  const sound = new WorkshopSound()
  const audible = ref(sound.enabled)
  const motor = () => sound.turn(spinning.value && ['throw', 'trim', 'glaze'].includes(stage.value))
  const unlock = () => {
    sound.unlock()
    motor()
  }
  function toggleAudio() {
    sound.toggle()
    audible.value = sound.enabled
    motor()
  }
  watch([stage, spinning], motor)
  const collection = useCollection()
  const name = ref('')
  const shelf = ref(false)
  const pinned = ref('')
  function pin(id: string) {
    pinned.value = pinned.value === id ? '' : id
    try {
      localStorage.setItem('clayspin:display', pinned.value)
    } catch {
      collection.toast('工作台布置仅在本页保留。')
    }
  }
  watch([pinned, collection.gallery], () => {
    studio.replica.place(collection.gallery.value.find((a) => a.piece.id === pinned.value)?.piece)
    studio.invalidateBackdrop()
  })
  const visiting = ref(false)
  const ready = ref(false)
  const saved = computed(() => collection.gallery.value.find((a) => a.piece.id === work.value.id))
  const title = computed(() => name.value.trim() || order.value?.title || '无题')
  let previous: { draft: Draft; history: History<Piece>; color: Pigment } | undefined

  function snapshot(): Draft {
    return { version: 1, piece: work.value, name: name.value, stage: stage.value }
  }

  watch([work, stage, name], () => {
    if (ready.value && !visiting.value) collection.persist(snapshot())
  })

  function restore(draft: Draft, timeline?: History<Piece>) {
    controls.clear()
    history = timeline ?? new History(draft.piece)
    name.value = draft.name
    painter.color.value = findOrder(draft.piece.orderId)?.pigment ?? 1
    show(history.current)
    view('home')
    enter(draft.stage)
    if (timeline) {
      history = timeline
      past.value = history.canUndo
      future.value = history.canRedo
    }
  }

  function openArt(art: Artwork) {
    if (!visiting.value) previous = { draft: snapshot(), history, color: painter.color.value }
    visiting.value = true
    shelf.value = false
    restore(art)
  }

  function leaveArt() {
    if (!previous) return
    restore(previous.draft, previous.history)
    painter.color.value = previous.color
    previous = undefined
    visiting.value = false
  }

  function duplicate() {
    const piece = work.value
    previous = undefined
    visiting.value = false
    restart('free')
    history = new History({
      ...history.current,
      clay: piece.clay,
      body: piece.body,
      layer: piece.layer.slice(),
    })
    show(history.current)
    collection.toast('已复制为自由新作，可以继续拉坯。')
  }

  function collect(deliver: boolean) {
    if (stage.value !== 'admire' || collection.busy.value || saved.value?.delivered) return
    if (deliver && !order.value) return
    if (visiting.value) {
      // Deliver the immutable original without overwriting the active draft
      // or replacing the photograph with the current viewing angle.
      if (!deliver || !saved.value) return
      sound.effect('collect')
      return collection.save(saved.value, true)
    }
    sound.effect('collect')
    const thumbnail = portrait(studio, work.value.clay, 320).toDataURL('image/webp', 0.9)
    return collection.save(
      { ...snapshot(), stage: 'admire', thumbnail, name: title.value, savedAt: Date.now(), delivered: false },
      deliver,
    )
  }

  function model() {
    try {
      downloadStl(studio.clay.geometry, title.value)
    } catch {
      collection.toast('无法导出封闭网格，请试试导出图片。')
    }
  }

  function download() {
    downloadPortrait(studio, work.value.clay, title.value)
  }

  function nextOrder() {
    const i = orders.findIndex((o) => o.id === work.value.orderId)
    restart(i < 0 ? 'free' : orders[(i + 1) % orders.length].id)
  }

  const outline = ref(false)
  const projection = shallowRef<Projection>({ x: 0, y: 0, scale: 1, pitch: 0 })
  const painter = usePainter(work)
  const hasGlaze = computed(() => work.value.layer.some(Boolean))
  const message = computed(() => guidance(work.value, stage.value, trimTool.value, painter.paintTool.value))
  const choosing = ref(false)
  const pending = ref<OrderId>()
  const measures = ref(true)
  const showOutline = computed(() => outline.value && order.value && ['throw', 'trim'].includes(stage.value))

  function fit() {
    const guide = showOutline.value ? order.value : undefined
    studio.fitClay(work.value.clay, false, guide?.height, guide?.diameter)
  }
  watch(showOutline, () => {
    if (['throw', 'trim'].includes(stage.value)) fit()
  })

  function choose(id: OrderId) {
    choosing.value = false
    if (id === work.value.orderId) return
    if (work.value.clay.opening > 0) pending.value = id
    else restart(id)
  }
  const dims = shallowRef(dimensions(work.value.clay))
  const advice = ref('')
  function measure(piece: Piece) {
    dims.value = dimensions(piece.clay)
    const goal = order.value
    advice.value = goal && piece.clay.opening === 1 ? compare(piece.clay, goal).advice : ''
  }
  const result = computed(() => (stage.value === 'admire' ? score(work.value) : null))
  let history = new History(work.value)
  let studio: Studio
  let controls: Controls
  let changed = false
  let preview = work.value
  let knife: Contact | undefined
  let knifeAge = 0,
    lastAt = 0
  const heat = ref(0)
  let elapsed = 0

  function skip() {
    if (stage.value === 'bisque' || stage.value === 'kiln') enter(nextStage(stage.value))
  }

  function enter(next: Stage) {
    controls.clear()
    studio.effects.clear()
    if (next === 'admire' && stage.value === 'reveal') {
      sound.effect('open')
      guide(false)
    }
    stage.value = next
    const mode = next === 'admire' ? 'admire' : next === 'kiln' || next === 'reveal' ? 'kiln' : 'wheel'
    studio.present(work.value.clay, mode, work.value.orderId)
    decorated.value = canDecorate.value = studio.decoration.children.length > 0
    if (next === 'throw' || next === 'trim') fit()
    if (next === 'kiln') studio.view('home')
    elapsed = heat.value = 0
    if (next === 'glaze') {
      history = new History(work.value)
      past.value = future.value = false
    }
    studio.clay.material.uniforms.painted.value = ['glaze', 'kiln', 'reveal', 'admire'].includes(next) ? 1 : 0
    studio.clay.material.uniforms.dry.value = ['throw', 'trim', 'bisque'].includes(next) ? 0 : 1
    studio.invalidate()
  }

  function restart(id: OrderId = work.value.orderId) {
    controls.clear()
    name.value = ''
    pending.value = undefined
    outline.value = false
    painter.color.value = findOrder(id)?.pigment ?? 1
    painter.paintTool.value = 'dip'
    trimTool.value = 'sponge'
    history = new History(newPiece(id))
    show(history.current)
    view('home')
    enter('throw')
  }

  function cut() {
    controls.clear()
    if (work.value.cut) return
    sound.effect('cut')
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
      const x = clamp((grip.x - studio.project(0, 0).x) / grip.scale, -r, r)
      studio.effects.chip(x, grip.at * c.height, Math.sqrt(Math.max(0, r * r - x * x)))
    }
    changed = true
    studio.preview(preview.clay)
  }

  function runGlaze() {
    controls.clear()
    const piece = work.value
    const layer = flow(piece.layer, piece.clay)
    if (piece.layer.every((v, i) => v === layer[i])) {
      collection.toast('釉色已到底足，试试先画一条不同色的色带。')
      return
    }
    sound.effect('water')
    history.commit({ ...piece, layer })
    show(history.current)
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
    measure(piece)
    studio.clay.material.uniforms.body.value = piece.body ?? 0
    studio.display(piece.clay)
    studio.glaze.setLayer(piece.layer)
    fit()
    past.value = history.canUndo
    future.value = history.canRedo
  }

  function undo() {
    controls.clear()
    studio.effects.clear()
    show(history.undo())
    if (work.value.clay.opening < 1) enter('throw')
  }
  function redo() {
    controls.clear()
    show(history.redo())
  }
  function reset() {
    controls.clear()
    enter('throw')
    history.commit({ ...newPiece(work.value.orderId), body: work.value.body })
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
    if (document.querySelector('dialog[open]') || e.target instanceof HTMLInputElement) return
    if (!['throw', 'trim', 'glaze'].includes(stage.value)) return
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
        if (!['throw', 'trim', 'glaze'].includes(stage.value)) return false
        contact.value = p
        touching.value = p.touch
        changed = limited.value = false
        if (p.belowTop) collection.toast('先按住泥团顶部，向下压出一个窝。')
        if (stage.value === 'glaze') {
          sound.effect('water')
          painter.begin(studio, p)
          draw(painter.draw(studio, p, p))
        }
        if (stage.value === 'trim') {
          if (trimTool.value === 'sponge') sound.effect('water')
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
        if (grip.belowTop) return
        const prev = contact.value ?? grip
        sound.rub(Math.hypot(p.x - prev.x, p.y - prev.y), !!knife)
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
        const motion = displacement(grip, p)
        const travel = c.opening < 1 ? p.y - grip.y : Math.hypot(motion.radial, motion.vertical) * grip.scale
        if (travel < (grip.touch ? 4 : 2)) {
          // A hand returning to the original grip is a cancelled edit, even
          // after a long excursion. Preserve redo and avoid smoothing the shape.
          if (changed) {
            changed = limited.value = false
            preview = work.value
            measure(preview)
            studio.display(c)
          }
          return
        }
        if (c.opening < 1) {
          const depth = (p.y - grip.y) / Math.min(110, grip.scale * 2.15)
          preview = { ...work.value, clay: press(c, depth) }
        } else {
          const result = shape(c, motion)
          limited.value = result.limited
          preview = {
            ...work.value,
            clay: result.clay,
            pulled: work.value.pulled || result.clay.height > c.height + 0.45,
            shaped: work.value.shaped || (grip.at > 0.78 && Math.abs(motion.radial) > 0.22),
          }
        }
        changed = true
        measure(preview)
        studio.preview(preview.clay)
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
      const current = projection.value
      const base = studio.project(0, 0)
      if (
        current.scale !== studio.scale ||
        current.y !== base.y ||
        current.pitch !== studio.pitch ||
        current.x !== base.x
      )
        projection.value = { ...base, scale: studio.scale, pitch: studio.pitch }
      const c = preview.clay
      anchor.value = Math.round(studio.project(0, c.height).y)
      const guideHeight = Math.max(c.height, showOutline.value ? (order.value?.height ?? 0) : 0)
      const r = c.opening ? c.radius[c.radius.length - 1] : 0
      const roof = studio.project(0, guideHeight, -r).y
      caption.value = Math.round(roof - (c.opening ? 76 : 130))
    }
    window.addEventListener('keydown', keys)
    // Creating the audio device can block on a cold start. Commit the
    // first gesture before opening it. Touch activation also starts on up.
    window.addEventListener('pointerup', unlock)
    window.addEventListener('keydown', unlock, true)
  }

  onMounted(async () => {
    try {
      init()
      // Practice strokes use the game controls and renderer, but never
      // open the vault or replace a player's existing work in progress.
      if (practice) {
        measure(practice)
        ready.value = true
        return
      }
      const draft = await collection.load()
      try {
        pinned.value = localStorage.getItem('clayspin:display') ?? ''
      } catch {
        /* The shelf also works without persistent preferences. */
      }
      if (!canvas.value) {
        collection.close()
        return
      }
      if (draft) restore(draft)
      ready.value = true
    } catch (error) {
      console.error(error)
      failed.value = true
    }
  })
  onUnmounted(() => {
    window.removeEventListener('keydown', keys)
    window.removeEventListener('pointerup', unlock)
    window.removeEventListener('keydown', unlock, true)
    sound.dispose()
    controls?.dispose()
    studio?.dispose()
    collection.close()
  })

  return {
    hasGlaze,
    pinned,
    pin,
    choosingClay,
    changeClay,
    decorated,
    canDecorate,
    toggleDecoration,
    guide,
    touching,
    feedback,
    caption,
    message,
    helping,
    audible,
    toggleAudio,
    ...collection,
    name,
    shelf,
    visiting,
    ready,
    saved,
    title,
    openArt,
    leaveArt,
    duplicate,
    collect,
    runGlaze,
    download,
    model,
    nextOrder,
    advice,
    result,
    order,
    choosing,
    pending,
    choose,
    outline,
    showOutline,
    measures,
    projection,
    ...painter,
    restart,
    heat,
    skip,
    stage,
    enter,
    cut,
    trimTool,
    failed,
    work,
    dims,
    contact,
    spinning,
    limited,
    past,
    future,
    anchor,
    hint,
    toggleWheel,
    view,
    undo,
    redo,
    reset,
  }
}

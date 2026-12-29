<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import App from '../App.vue'
import Modal from '../components/Modal.vue'
import { newPiece } from '../game/piece'
import { press, shape } from '../model/clay'
import { duration, summarize } from './frames'

// Start with the same open cup on each visit, even with an existing draft.
const cup = newPiece()
cup.clay = shape(press(cup.clay, 1), { at: 0.85, vertical: 2.75, radial: 0 }).clay
cup.pulled = true

const help = ref(true)
const status = ref('按住杯身')
const result = ref<ReturnType<typeof summarize>>()
const details = ref('')
const copied = ref(false)
const fallback = ref(false)
const times: number[] = []
let grip: PointerEvent | undefined
let frame = 0,
  movedAt = 0,
  movedFrames = 0
let x = 0,
  y = 0
let moved = false,
  done = false
const leave = () => location.replace(location.pathname)
const retry = () => location.reload()

function cancel() {
  if (!grip) return
  cancelAnimationFrame(frame)
  grip = undefined
  status.value = '重新拖动'
}

async function start(event: PointerEvent) {
  if (grip) return cancel()
  if (!event.isPrimary || !(event.target instanceof HTMLCanvasElement)) return
  const main = event.target.closest('main.throw')
  if (!main) return
  grip = event
  x = event.clientX
  y = event.clientY
  times.length = 0
  frame = movedFrames = 0
  done = moved = false
  await nextTick()
  // The game only shows the contact ring on an accepted clay grip.
  if (grip === event && !main.querySelector('.contact')) cancel()
}

function move(event: PointerEvent) {
  if (event.pointerId !== grip?.pointerId || done) return
  if (Math.hypot(event.clientX - x, event.clientY - y) < (frame ? 1 : 5)) return
  x = event.clientX
  y = event.clientY
  movedAt = performance.now()
  moved = true
  if (!frame) frame = requestAnimationFrame(tick)
}

function tick(now: number) {
  if (!grip || document.hidden || performance.now() - movedAt > 900) return cancel()
  times.push(now)
  if (moved) movedFrames++
  moved = false
  const elapsed = now - times[0]
  if (elapsed >= duration) {
    done = true
    status.value = '请松手'
    return
  }
  status.value = Math.ceil((duration - elapsed) / 1000) + ' 秒'
  frame = requestAnimationFrame(tick)
}

function end(event: PointerEvent) {
  if (!grip || event.pointerId !== grip.pointerId) return
  const canvas = grip.target as HTMLCanvasElement
  cancelAnimationFrame(frame)
  grip = undefined
  const stats = summarize(times)
  if (!stats || movedFrames < 3) {
    status.value = '至少 3 秒'
    return
  }
  const input = event.isTrusted ? (event.pointerType === 'touch' ? '触控' : event.pointerType) : '合成事件'
  const layer = canvas.style.opacity === '0' ? '分层预览' : 'WebGL'
  details.value = [
    input,
    innerWidth + ' × ' + innerHeight,
    'DPR ' + devicePixelRatio,
    layer + ' ' + canvas.width + ' × ' + canvas.height,
    '移动输入 ' + movedFrames + ' 帧',
  ].join(' · ')
  result.value = stats
}

async function copy() {
  const r = result.value
  if (!r) return
  const line = [
    '泥间 · 连续拉坯',
    details.value,
    (r.elapsed / 1000).toFixed(1) + ' 秒 · ' + r.fps.toFixed(1) + ' FPS',
    'P95 ' + r.p95.toFixed(1) + ' ms · 最长 ' + r.longest.toFixed(1) + ' ms',
    '超过 25 ms 的帧间隔 ' + r.long + ' / ' + r.count,
    ...(r.rates.length ? ['每 5 秒 FPS  ' + r.rates.join(' / ')] : []),
  ].join('\n')
  try {
    await navigator.clipboard.writeText(line)
    copied.value = true
  } catch {
    fallback.value = true
  }
}

onMounted(() => {
  document.addEventListener('visibilitychange', cancel)
  window.addEventListener('blur', cancel)
  window.addEventListener('resize', cancel)
})
onUnmounted(() => {
  cancel()
  document.removeEventListener('visibilitychange', cancel)
  window.removeEventListener('blur', cancel)
  window.removeEventListener('resize', cancel)
})
</script>

<template>
  <div
    class="trial"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="cancel"
    @lostpointercapture="cancel"
  >
    <App :practice="cup" />
  </div>
  <button class="timer" aria-label="查看拉坯测试说明" @click="help = true">{{ status }}</button>
  <Modal v-if="help" title="连续拉坯测试" @close="leave">
    <p>
      按住杯身侧面，来回轻拉 <b>30 秒</b>。左上角开始倒计时，出现「请松手」后松开。拖满 3
      秒就可以提前松手查看短测结果。
    </p>
    <p class="note">
      保持单指移动。停住、切到后台或旋转屏幕会中断计时。临时茶盏不会覆盖草稿，结果只在本机显示。
    </p>
    <div class="actions">
      <button @click="leave">回到游戏</button><button class="primary" @click="help = false">准备好了</button>
    </div>
  </Modal>
  <Modal v-else-if="result" :title="result.elapsed >= duration ? '连续拉坯结果' : '短测结果'" @close="retry">
    <div class="report">
      <p class="score">
        <b>{{ result.fps.toFixed(1) }}</b> FPS <span>连续 {{ (result.elapsed / 1000).toFixed(1) }} 秒</span>
      </p>
      <ul>
        <li>
          帧间隔 P95 <b>{{ result.p95.toFixed(1) }} ms</b>
        </li>
        <li>
          最长帧间隔 <b>{{ result.longest.toFixed(1) }} ms</b>
        </li>
        <li>
          超过 25 ms <b>{{ result.long }} / {{ result.count }}</b>
        </li>
      </ul>
      <p v-if="result.rates.length" class="windows">
        <span>每 5 秒 FPS</span> <b v-for="(rate, index) in result.rates" :key="index">{{ rate }}</b>
      </p>
      <p class="note">{{ details }}</p>
      <p class="note">按浏览器动画回调计算。60 FPS 对应每帧约 16.7 毫秒，低电量模式可能限制刷新率。</p>
    </div>
    <p v-if="fallback" role="status">无法访问剪贴板，可截屏保存结果。</p>
    <div class="actions">
      <button @click="leave">回游戏</button><button @click="retry">再测</button
      ><button class="primary" @click="copy">{{ copied ? '已复制' : '复制结果' }}</button>
    </div>
  </Modal>
</template>

<style scoped>
.trial :deep(header) {
  visibility: hidden;
}
.timer {
  position: fixed;
  left: var(--edge);
  top: var(--top, 20px);
  min-width: 84px;
  padding: 0 10px;
  color: #fff8e9;
  background: #26594d;
  border-radius: 23px;
  box-shadow: 0 3px 10px #48210022;
  font-variant-numeric: tabular-nums;
}
p {
  line-height: 1.75;
}
.note {
  font-size: 13px;
  color: #745f50;
}
.score {
  display: flex;
  align-items: baseline;
  gap: 7px;
  color: #26594d;
  font-weight: bold;
  margin: 6px 0;
}
.score b {
  font:
    bold 42px/1.35 Georgia,
    serif;
}
.score span {
  margin-left: auto;
  color: #745f50;
  font-size: 14px;
  font-weight: normal;
}
.report {
  font-variant-numeric: tabular-nums;
  user-select: text;
}
.windows {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px;
  background: #e8efe7;
  color: #26594d;
  border-radius: 10px;
  padding: 6px 8px;
  font-size: 12px;
  margin: 3px 0;
}
.windows span {
  width: 100%;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  border-top: 1px solid #e3d9c8;
  padding: 9px 0;
}
.actions {
  gap: 6px;
  flex-wrap: wrap;
}
.actions button {
  padding: 0 10px;
}
@media (max-width: 350px) {
  .actions button {
    font-size: 14px;
    padding: 0 7px;
  }
  .score b {
    font-size: 36px;
  }
}
@media (max-height: 490px) {
  .windows span {
    width: auto;
  }
  .report {
    display: grid;
    grid-template-columns: 1fr 1.4fr;
    align-items: center;
    column-gap: 18px;
  }
  .score {
    flex-wrap: wrap;
  }
  .score span {
    width: 100%;
  }
  .note {
    margin: 6px 0;
  }
  .report li {
    padding: 3px 0;
    font-size: 13px;
  }
  .score b {
    font-size: 32px;
  }
}
</style>

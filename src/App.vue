<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { lump } from './model/clay'
import { Studio } from './studio/studio'

const canvas = ref<HTMLCanvasElement>()
const failed = ref(false)
let studio: Studio
onMounted(() => {
  try { studio = new Studio(canvas.value!, lump()) }
  catch (error) { console.error(error); failed.value = true }
})
onUnmounted(() => studio?.dispose())
</script>

<template>
  <main>
    <canvas ref="canvas" aria-label="陶轮与陶泥"></canvas>
    <p v-if="failed">无法启动 WebGL 2，请开启浏览器硬件加速后刷新，或换用支持 WebGL 2 的浏览器。</p>
  </main>
</template>

<style>
body { margin: 0; background: #e9d2b1; }
main { position: fixed; inset: 0; overflow: hidden; }
main::before { content: ''; position: absolute; inset: -2%; background: url('/studio.webp') center top / 100% max(40%, 34vw) no-repeat; filter: blur(3px); }
canvas { position: absolute; width: 100%; height: 100%; touch-action: none; }
p { position: absolute; inset: 40% 15% auto; padding: 20px; background: #fcf3e4; }
</style>

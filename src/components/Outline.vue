<script setup lang="ts">
import { computed } from 'vue'
import { target, type Order } from '../game/orders'
import type { Projection } from '../studio/studio'
const props = defineProps<{ order: Order; projection: Projection }>()
const path = computed(() => {
  const { scale, pitch } = props.projection
  const points = Array.from({ length: 81 }, (_, i) => {
    const t = i / 80
    return [target(props.order, t) * scale, -t * props.order.height * scale * Math.cos(pitch)]
  })
  return [1, -1].map((s) => 'M' + points.map(([x, y]) => x * s + ',' + y).join('L')).join('')
})
const rim = computed(() => (props.order.mouth * props.projection.scale) / 2)
</script>
<template>
  <svg class="outline" aria-hidden="true">
    <g :transform="'translate(' + projection.x + ' ' + projection.y + ')'">
      <path :d="path" />
      <ellipse
        :rx="rim"
        :ry="Math.max(0.7, rim * Math.sin(projection.pitch))"
        :cy="-order.height * projection.scale * Math.cos(projection.pitch)"
      />
      <ellipse
        :rx="order.points[0][1] * projection.scale"
        :ry="Math.max(0.7, order.points[0][1] * projection.scale * Math.sin(projection.pitch))"
      />
    </g>
  </svg>
</template>

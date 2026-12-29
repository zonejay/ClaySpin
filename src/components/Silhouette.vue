<script setup lang="ts">
import { computed, useId } from 'vue'
import { type Order, target } from '../game/orders'
import { glazes } from '../model/glaze'

const props = defineProps<{ order: Order }>()
const id = useId()
const color = computed(() => glazes[props.order.pigment - 1].color)
const scale = computed(() => 60 / Math.max(props.order.height, props.order.diameter))
const h = computed(() => props.order.height * scale.value)
const r = computed(() => (props.order.mouth * scale.value) / 2)
const path = computed(() => {
  const points = Array.from({ length: 51 }, (_, i) => target(props.order, i / 50) * scale.value)
  const side = (s: number) => points.map((x, i) => s * x + ',' + (-h.value * i) / 50)
  return 'M' + side(1).reverse().join('L') + 'Q0,6 ' + side(-1).join('L') + 'Z'
})
</script>

<template>
  <svg class="silhouette" viewBox="0 0 76 76" aria-hidden="true">
    <defs>
      <linearGradient :id="id">
        <stop :stop-color="color" />
        <stop offset=".24" :stop-color="color" />
        <stop offset=".86" stop-color="#53371f" stop-opacity=".3" />
        <stop offset="1" :stop-color="color" />
      </linearGradient>
    </defs>
    <g :transform="'translate(38,' + (38 + h / 2) + ')'" stroke="#705237" stroke-width="1.2">
      <ellipse :rx="order.diameter * scale * 0.48" ry="4" cy="3" fill="#4c2617" opacity=".13" stroke="none" />
      <path :d="path" :fill="color" />
      <path :d="path" :fill="'url(#' + id + ')'" />
      <ellipse :rx="r" :ry="r * 0.15" :cy="-h" fill="#775237" stroke-width="1.7" :stroke="color" />
      <ellipse :rx="r" :ry="r * 0.15" :cy="-h" fill="none" />
      <path
        v-if="order.id !== 'vase'"
        :d="'M' + -r * 0.91 + ',' + -h * 0.8 + ' q' + r * 0.91 + ',8 ' + r * 1.82 + ',0'"
        opacity=".55"
        fill="none"
      />
    </g>
  </svg>
</template>

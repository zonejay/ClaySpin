<script setup lang="ts">
import { Sprout } from '@lucide/vue'
import { orders, type OrderId } from '../game/orders'
import { glazes } from '../model/glaze'
import Silhouette from './Silhouette.vue'
import Modal from './Modal.vue'

defineProps<{ current: OrderId }>()
defineEmits<{ close: []; select: [id: OrderId] }>()
</script>

<template>
  <Modal title="今日委托" @close="$emit('close')">
    <div class="orders">
      <button
        v-for="o in orders"
        :key="o.id"
        :class="{ selected: current === o.id }"
        @click="$emit('select', o.id)"
      >
        <Silhouette :order="o" />
        <span
          ><b>{{ o.title }}</b>
          <small>{{ o.brief }}</small>
          <small
            >高 {{ o.height }} · 最宽 {{ o.diameter }} · 口径 {{ o.mouth }} cm　{{
              glazes[o.pigment - 1].name
            }}</small
          >
        </span>
      </button>
      <button :class="{ selected: current === 'free' }" @click="$emit('select', 'free')">
        <Sprout :size="44" />
        <span><b>自由创作</b><small>随心做一件喜欢的器物，不评分。</small></span>
      </button>
    </div>
  </Modal>
</template>

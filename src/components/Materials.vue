<script setup lang="ts">
import { Check } from '@lucide/vue'
import { materials, type Body } from '../game/materials'
import Modal from './Modal.vue'

defineProps<{ body: Body }>()
defineEmits<{ close: []; change: [id: Body] }>()
</script>
<template>
  <Modal title="选择泥料" @close="$emit('close')">
    <div class="orders">
      <button
        v-for="(item, id) in materials"
        :key="item.name"
        :class="{ selected: body === id }"
        @click="$emit('change', id as Body)"
      >
        <i :style="{ backgroundColor: item.color }"></i>
        <span
          ><b>{{ item.name }}</b
          ><small>{{ item.note }}</small></span
        >
        <Check v-if="body === id" :size="18" />
      </button>
    </div>
    <small>更换泥料会保留手捏的器型。</small>
  </Modal>
</template>
<style scoped>
i {
  width: 46px;
  height: 40px;
  border-radius: 55% 51% 42% 45%;
  box-shadow:
    inset 5px 7px 9px #fff4dc80,
    inset -6px -7px 8px #33100570,
    0 3px 4px #39221037;
}
.orders {
  margin-bottom: 14px;
}
</style>

<script setup lang="ts">
import { Check, Coins, LockKeyhole } from '@lucide/vue'
import { glazes, type Pigment } from '../model/glaze'
import type { Profile } from '../game/storage'
import Modal from './Modal.vue'
defineProps<{ profile: Profile; busy: boolean }>()
defineEmits<{ close: []; buy: [id: Pigment] }>()
</script>
<template>
  <Modal title="釉色匣" @close="$emit('close')">
    <p class="balance"><Coins :size="18" /> {{ profile.coins }} 金币 · 交付委托可赚取金币</p>
    <div class="cabinet">
      <div v-for="g in glazes" :key="g.id">
        <i class="chip" :style="{ backgroundColor: g.color }"></i>
        <b>{{ g.name }}</b>
        <span v-if="profile.owned.includes(g.id)"><Check :size="16" />已拥有</span>
        <span v-else-if="!g.cost"><LockKeyhole :size="15" />首次交付</span>
        <button
          v-else
          :disabled="busy || g.cost > profile.coins"
          :aria-label="'兑换' + g.name"
          @click="$emit('buy', g.id)"
        >
          兑换 · {{ g.cost }} 金币
        </button>
      </div>
    </div>
  </Modal>
</template>
<style scoped>
.balance,
.cabinet span {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #8a6032;
  font-size: 14px;
}
.cabinet {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.cabinet > div {
  background: #f4e8d6;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 14px 4px 4px;
  gap: 5px;
  border-radius: 16px;
}
.cabinet .chip {
  width: 52px;
  height: 52px;
  border-radius: 50%;
}
.cabinet span {
  height: 44px;
  color: #4f7666;
  font-size: 13px;
}
.cabinet button {
  color: white;
  background: var(--rust);
  padding: 0 10px;
  font-size: 13px;
}
</style>

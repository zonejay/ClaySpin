<script setup lang="ts">
import { computed } from 'vue'
import { Check } from '@lucide/vue'
import type { Stage } from '../game/piece'
const props = defineProps<{ stage: Stage }>()
const current = computed(
  () => ({ throw: 0, trim: 1, bisque: 1, glaze: 2, kiln: 3, reveal: 3, admire: 4 })[props.stage],
)
</script>
<template>
  <ol class="steps" aria-label="制陶进度">
    <li
      v-for="(step, i) in ['拉坯', '修坯', '施釉', '烧制', '鉴赏']"
      :key="step"
      :aria-current="current === i ? 'step' : undefined"
      :class="{ done: i < current }"
    >
      <i><Check v-if="i < current" :size="12" />{{ i >= current ? i + 1 : '' }}</i
      >{{ step }}
    </li>
  </ol>
</template>
<style scoped>
.steps {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 10px 19px;
  min-height: 46px;
  border-radius: 32px;
  background: #fff8eae8;
  box-shadow: 0 5px 17px #4f311424;
  position: absolute;
  left: 50%;
  top: 24px;
  transform: translateX(-50%);
  pointer-events: none;
}
li {
  list-style: none;
  display: flex;
  gap: 7px;
  align-items: center;
  white-space: nowrap;
  font-size: 14px;
  color: #856f5c;
}
li + li::before {
  content: '';
  height: 1px;
  background: #cbb598;
  width: 18px;
  margin: 0 4px 0 11px;
}
i {
  display: grid;
  place-items: center;
  border: 1px solid #bba790;
  height: 20px;
  width: 20px;
  border-radius: 50%;
  font:
    13px/1 Georgia,
    serif;
}
[aria-current] {
  font-weight: bold;
  color: var(--rust);
}
[aria-current] i {
  border-color: var(--rust);
  background: var(--rust);
  color: white;
}
.done i {
  color: white;
  background: #517267;
  border-color: #517267;
}
.done {
  color: #517267;
}
@media (max-width: 1110px) {
  .steps {
    display: none;
  }
}
</style>

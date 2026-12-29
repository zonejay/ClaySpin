<script setup lang="ts">
import { ArrowDown, MoveUp, MoveHorizontal, Waves, Scan, PenTool } from '@lucide/vue'
import Modal from './Modal.vue'

defineProps<{ hint: boolean }>()
defineEmits<{ close: []; guide: [on: boolean] }>()
const keys = [
  [ArrowDown, '开孔', '按住泥团顶部向下拖，直到内腔打开。'],
  [MoveUp, '提拉', '沿泥壁向上提，或按住口沿向下压矮。'],
  [MoveHorizontal, '塑形', '捏住一侧向里收、向外扩。抓在腰部收腰，抓住上沿调口。'],
  [PenTool, '修坯', '海绵抹平，刻刀按住刻环纹。细线切底后可定型，也可直接定型。'],
  [Waves, '施釉', '选色后在器身上下拖动浸釉。按住笔刷画一圈，停下转盘可画花纹。'],
  [Scan, '观察', '拖动背景环视，滚轮或双指缩放。按回正找回拉坯视角。'],
] as const
</script>
<template>
  <Modal title="拉坯小记" @close="$emit('close')">
    <div v-for="[icon, title, description] in keys" :key="title" class="tip">
      <component :is="icon" :size="20" /><b>{{ title }}</b
      ><span>{{ description }}</span>
    </div>
    <p>按 Ctrl / ⌘ + Z 撤销，加 Shift 重做。点击金币可兑换釉色。作品只保存在当前浏览器。</p>
    <div class="actions">
      <button v-if="hint" @click="$emit('guide', false)">关闭引导</button>
      <button class="primary" @click="$emit('guide', true)">查看当前引导</button>
    </div>
  </Modal>
</template>
<style scoped>
.tip {
  display: grid;
  grid-template-columns: 20px 36px 1fr;
  gap: 10px;
  font-size: 14px;
  margin: 16px 0;
  line-height: 1.65;
}
.tip svg {
  color: #ad482b;
  margin-top: 2px;
}
p {
  background: #f5ebda;
  color: #76543d;
  padding: 10px;
  font-size: 13px;
  border-radius: 10px;
}
</style>

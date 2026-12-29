<script setup lang="ts">
import { ref } from 'vue'
import { Box, ArrowLeft, ArrowRight, Copy, Download, Heart, RotateCcw, Send } from '@lucide/vue'
import type { Artwork } from '../game/storage'
import type { score } from '../game/scoring'
import Modal from './Modal.vue'

const props = defineProps<{
  saved?: Artwork
  result: ReturnType<typeof score>
  placeholder: string
  visiting: boolean
  busy: boolean
}>()
const emit = defineEmits<{
  collect: [deliver: boolean]
  next: []
  restart: []
  leave: []
  duplicate: []
  download: []
  model: []
}>()
const name = defineModel<string>({ required: true })
const confirm = ref<'duplicate' | 'restart'>()
function again() {
  if (props.saved) emit('restart')
  else confirm.value = 'restart'
}
function proceed() {
  if (confirm.value === 'duplicate') emit('duplicate')
  else emit('restart')
  confirm.value = undefined
}
</script>
<template>
  <aside class="ticket result paper">
    <h2 v-if="visiting || saved?.delivered">{{ saved?.name }}</h2>
    <input v-else v-model="name" aria-label="作品名" :placeholder="placeholder" maxlength="24" />
    <template v-if="result">
      <strong>{{ result.total }} <small>分</small></strong>
      <div class="parts">
        <small v-for="(value, key) in result.parts" :key="key">{{ key }} {{ value }}</small>
      </div>
      <p>{{ result.feedback }}</p>
      <small class="reward">{{ saved?.delivered ? '已交付' : '交付奖励' }} · +{{ result.reward }} 金币</small>
    </template>
    <p v-else>自由创作 · 独一无二的手作</p>
  </aside>
  <div class="dock final-dock">
    <div class="tools paper">
      <button v-if="visiting" :disabled="busy" @click="emit('leave')"><ArrowLeft />返回</button>
      <button v-else :disabled="busy" @click="again"><RotateCcw />重做</button>
      <button title="导出 PNG 图片" aria-label="导出" @click="emit('download')"><Download />图片</button>
      <button title="导出毫米制 STL 模型" @click="emit('model')"><Box />STL</button>
      <button
        v-if="visiting && result && saved && !saved.delivered"
        :disabled="busy"
        @click="emit('collect', true)"
      >
        <Send />交付
      </button>
      <button
        v-if="!visiting && !saved?.delivered && (result || saved)"
        :disabled="busy || (!!saved && saved.name === (name.trim() || placeholder))"
        @click="emit('collect', false)"
      >
        <Heart :fill="saved ? 'currentColor' : 'none'" />{{
          saved ? (saved.name === (name.trim() || placeholder) ? '已收藏' : '更新') : '收藏'
        }}
      </button>
    </div>
    <button v-if="visiting" class="primary" :disabled="busy" @click="confirm = 'duplicate'">
      <Copy />复制新作
    </button>
    <button
      v-else-if="result && !saved?.delivered"
      class="primary"
      :disabled="busy"
      @click="emit('collect', true)"
    >
      交付 <ArrowRight />
    </button>
    <button v-else-if="!result && !saved" class="primary" :disabled="busy" @click="emit('collect', false)">
      保存作品 <Heart />
    </button>
    <button v-else class="primary" :disabled="busy" @click="emit('next')">
      {{ result ? '下一单' : '下一件' }} <ArrowRight />
    </button>
  </div>
  <Modal
    v-if="confirm"
    :title="confirm === 'duplicate' ? '复制到工作台？' : '从头再做一次？'"
    @close="confirm = undefined"
  >
    <p>当前未收藏的草稿将被替换，作品架里的原作会保留。</p>
    <div class="actions">
      <button @click="confirm = undefined">取消</button><button class="primary" @click="proceed">确认</button>
    </div>
  </Modal>
</template>

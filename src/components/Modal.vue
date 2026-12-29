<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { X } from '@lucide/vue'
defineProps<{ title: string }>()
defineEmits<{ close: [] }>()
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
onMounted(() => dialog.value!.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <div class="modal paper">
      <div class="modal-title">
        <h2>{{ title }}</h2>
        <button aria-label="关闭" @click="$emit('close')"><X /></button>
      </div>
      <slot />
    </div>
  </dialog>
</template>

<script setup lang="ts">
import { LibraryBig, Pin } from '@lucide/vue'
import { findOrder } from '../game/orders'
import type { Artwork } from '../game/storage'
import Modal from './Modal.vue'
defineProps<{ gallery: Artwork[]; pinned: string }>()
defineEmits<{ close: []; open: [art: Artwork]; pin: [id: string] }>()
</script>
<template>
  <Modal title="作品架" @close="$emit('close')">
    <div v-if="gallery.length" class="gallery">
      <article v-for="art in gallery" :key="art.piece.id">
        <button @click="$emit('open', art)">
          <img :src="art.thumbnail" loading="lazy" alt="" />
          <b>{{ art.name }}</b>
          <small
            >{{ findOrder(art.piece.orderId)?.title ?? '自由创作'
            }}{{ art.piece.orderId === 'free' ? '' : art.delivered ? ' · 已交付' : ' · 待交付' }}</small
          >
        </button>
        <button class="pin" :aria-pressed="pinned === art.piece.id" @click="$emit('pin', art.piece.id)">
          <Pin :size="14" /> {{ pinned === art.piece.id ? '从台上收起' : '摆上工作台' }}
        </button>
      </article>
    </div>
    <div v-else class="empty">
      <LibraryBig :size="36" />
      <p>架子上还没有陶器。<br />开窑后，收藏或交付第一件作品吧。</p>
    </div>
  </Modal>
</template>

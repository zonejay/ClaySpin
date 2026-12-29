import { ref, shallowRef } from 'vue'
import { archive, redeem, starter, valid, Vault, type Artwork, type Draft } from './storage'
import { glazes, type Pigment } from '../model/glaze'
import { rules } from './scoring'

export function useCollection() {
  const profile = shallowRef(starter())
  const gallery = shallowRef<Artwork[]>([])
  const busy = ref(false)
  const notice = ref('')
  const temporary = ref(false)
  let vault: Vault | undefined
  let timer = 0

  function toast(message: string) {
    clearTimeout(timer)
    notice.value = message
    timer = window.setTimeout(() => {
      notice.value = ''
    }, 3200)
  }
  function close() {
    clearTimeout(timer)
    vault?.close()
    vault = undefined
  }
  function offline() {
    close()
    temporary.value = true
    toast('本地存储不可用，进度仅在本页保留。可导出成品图片。')
  }
  async function load() {
    try {
      vault = await Vault.open()
      const state = await vault.load()
      profile.value = state.profile
      gallery.value = state.gallery
      if (state.draft && !valid(state.draft)) {
        toast('旧草稿无法读取，已为你准备一团新泥。')
        return
      }
      return state.draft
    } catch {
      offline()
    }
  }
  function persist(d: Draft) {
    if (vault) vault.draft(d).catch(offline)
  }
  async function save(art: Artwork, deliver: boolean) {
    if (busy.value) return
    busy.value = true
    const first = !profile.value.owned.includes(rules.firstGlaze)
    const prior = gallery.value.find((a) => a.piece.id === art.piece.id)
    try {
      let result
      if (vault) {
        try {
          result = await vault.save(art, deliver)
        } catch {
          offline()
        }
      }
      result ??= archive(profile.value, art, prior, deliver)
      profile.value = result.profile
      gallery.value = [result.art, ...gallery.value.filter((a) => a.piece.id !== art.piece.id)]
      if (!temporary.value)
        toast(
          result.paid
            ? '交付成功 · +' +
                result.paid +
                ' 金币' +
                (first ? ' · 解锁' + glazes[rules.firstGlaze - 1].name + '釉' : '')
            : '已收藏至作品架',
        )
    } finally {
      busy.value = false
    }
  }

  async function buy(id: Pigment) {
    if (busy.value) return
    busy.value = true
    try {
      let result
      if (vault) {
        try {
          result = await vault.buy(id)
        } catch {
          offline()
        }
      }
      profile.value = result ?? redeem(profile.value, id)
      if (profile.value.owned.includes(id)) toast('新釉色已解锁')
      else toast('金币不足，完成委托可以赚取金币。')
    } finally {
      busy.value = false
    }
  }
  return { profile, gallery, busy, notice, temporary, toast, load, persist, save, buy, close }
}

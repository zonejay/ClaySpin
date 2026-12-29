<script setup lang="ts">
import {
  Droplets,
  Flower2,
  CircleHelp,
  SquareDashedBottom,
  Volume2,
  VolumeX,
  LibraryBig,
  Coins,
  ChevronDown,
  ScanLine,
  Ruler,
  Sprout,
  Waves,
  Brush,
  ArrowRight,
  ArrowLeft,
  Eraser,
  PenTool,
  Slice,
  ArrowDown,
  CircleDot,
  Hand,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  Scan,
  Undo2,
  X,
} from '@lucide/vue'
import { ref } from 'vue'
import GlazeCabinet from './components/GlazeCabinet.vue'
import Steps from './components/Steps.vue'
import Help from './components/Help.vue'
import Shelf from './components/Shelf.vue'
import Finish from './components/Finish.vue'
import Silhouette from './components/Silhouette.vue'
import Materials from './components/Materials.vue'
import { materials } from './game/materials'
import Modal from './components/Modal.vue'
import Orders from './components/Orders.vue'
import Outline from './components/Outline.vue'
import { temperature } from './game/firing'
import { glazes } from './model/glaze'
import { useWorkshop } from './game/workshop'
import type { Piece } from './game/piece'
import './style.css'

const props = defineProps<{ practice?: Piece }>()
const cabinet = ref(false)
const {
  hasGlaze,
  pinned,
  pin,
  choosingClay,
  changeClay,
  runGlaze,
  decorated,
  canDecorate,
  toggleDecoration,
  touching,
  feedback,
  caption,
  message,
  helping,
  guide,
  audible,
  toggleAudio,
  buy,
  profile,
  name,
  shelf,
  gallery,
  visiting,
  ready,
  saved,
  busy,
  notice,
  temporary,
  openArt,
  leaveArt,
  duplicate,
  collect,
  download,
  model,
  nextOrder,
  advice,
  result,
  order,
  choosing,
  pending,
  choose,
  outline,
  showOutline,
  measures,
  projection,
  restart,
  color,
  paintTool,
  liquid,
  heat,
  skip,
  stage,
  enter,
  cut,
  trimTool,
  failed,
  work,
  dims,
  contact,
  spinning,
  limited,
  past,
  future,
  anchor,
  hint,
  toggleWheel,
  view,
  undo,
  redo,
  reset,
} = useWorkshop(props.practice)
</script>

<template>
  <main :class="stage">
    <div v-if="stage === 'kiln' || stage === 'reveal'" class="hearth">
      <div :style="{ opacity: temperature(heat) }"></div>
    </div>
    <canvas ref="canvas" aria-label="陶轮与陶泥"></canvas>
    <div class="shade"></div>
    <div v-if="failed" class="paper failure">
      无法启动 WebGL 2，请开启浏览器硬件加速后刷新，或换用支持 WebGL 2 的浏览器。
    </div>
    <template v-else-if="ready">
      <Steps :stage="stage" />
      <Help v-if="helping" :hint="hint" @close="helping = false" @guide="guide" />
      <nav v-if="!['bisque', 'kiln', 'reveal'].includes(stage)">
        <button class="coins paper" title="釉色匣 · 兑换釉色" aria-label="釉色匣" @click="cabinet = true">
          <Coins :size="19" />{{ profile.coins }}
        </button>
        <button
          class="paper icon"
          :aria-label="audible ? '关闭声音' : '开启声音'"
          :title="audible ? '关闭声音' : '开启声音'"
          @click="toggleAudio"
        >
          <Volume2 v-if="audible" :size="20" /><VolumeX v-else :size="20" />
        </button>
        <button class="paper icon" aria-label="帮助" title="帮助" @click="helping = true">
          <CircleHelp :size="20" />
        </button>
        <button class="paper shelf" aria-label="作品架" @click="shelf = true">
          <LibraryBig :size="20" /><span>作品架</span>
        </button>
      </nav>
      <GlazeCabinet v-if="cabinet" :profile="profile" :busy="busy" @close="cabinet = false" @buy="buy" />
      <Shelf
        v-if="shelf"
        :gallery="gallery"
        :pinned="pinned"
        @pin="pin"
        @close="shelf = false"
        @open="openArt"
      />
      <span v-if="temporary" class="temporary">仅本页保存</span>
      <div v-if="notice" class="toast" role="status">{{ notice }}</div>
      <Outline v-if="showOutline && order" :projection="projection" :order="order" />
      <header><img src="./assets/seal.svg" alt="" />泥间</header>
      <aside v-if="!['kiln', 'reveal', 'bisque', 'admire'].includes(stage)" class="ticket paper">
        <button class="change" aria-label="切换委托" @click="choosing = true">
          <Silhouette v-if="order" :order="order" /><Sprout v-else />
          <span
            ><small>{{ order ? '当前委托' : '随心塑造' }}</small
            ><b>{{ order?.title ?? '自由创作' }}</b></span
          >
          <ChevronDown :size="18" />
        </button>
        <template v-if="order">
          <p>“{{ order.brief }}”</p>
          <div class="sample">
            <i :style="{ background: glazes[order.pigment - 1].color }"></i
            >{{ glazes[order.pigment - 1].name }}
            <button v-if="stage !== 'glaze'" :aria-pressed="outline" @click="outline = !outline">
              <ScanLine :size="17" />目标线
            </button>
          </div>
        </template>
      </aside>
      <Materials v-if="choosingClay" :body="work.body" @close="choosingClay = false" @change="changeClay" />
      <Orders v-if="choosing" :current="work.orderId" @close="choosing = false" @select="choose" />
      <Modal v-if="pending" title="换一团新泥？" @close="pending = undefined">
        <p>切换后将放下这件尚未保存的作品，作品架里的收藏会保留。</p>
        <div class="actions">
          <button @click="pending = undefined">继续制作</button
          ><button class="primary" @click="restart(pending)">开始新作</button>
        </div>
      </Modal>
      <div v-if="message && hint && !contact" class="guide" :style="{ '--caption': caption + 'px' }">
        <Hand :size="20" />{{ message }}
        <button aria-label="跳过引导" @click="guide(false)"><X :size="16" /></button>
      </div>
      <div v-if="hint && !contact && work.clay.opening < 1" class="beacon" :style="{ top: anchor + 'px' }">
        <ArrowDown />
      </div>
      <template v-if="contact">
        <div class="contact" :style="{ top: contact.y + 'px', left: contact.x + 'px' }"></div>
        <span
          v-if="limited || (touching && hint && message)"
          class="feedback"
          :class="{ warning: limited }"
          :style="feedback"
          >{{ limited ? '这里已经很薄了' : message }}</span
        >
      </template>
      <template v-if="stage === 'glaze'">
        <svg
          v-if="paintTool === 'dip'"
          class="liquid"
          :style="{ top: liquid.top + 'px', width: liquid.width + 'px', height: liquid.depth + 5 + 'px' }"
        >
          <path :d="'M0 1 a' + liquid.width / 2 + ' ' + liquid.depth + ' 0 0 0 ' + liquid.width + ' 0'" />
        </svg>
        <div class="palette paper">
          <button
            v-for="g in glazes.filter((g) => profile.owned.includes(g.id))"
            :key="g.id"
            :aria-pressed="g.id === color"
            @click="color = g.id"
          >
            <i class="chip" :style="{ backgroundColor: g.color }"></i>{{ g.name }}
          </button>
          <button :disabled="!hasGlaze" title="让色带向下流淌" @click="runGlaze"><Droplets />流釉</button>
        </div>
      </template>
      <div v-if="stage !== 'kiln' && stage !== 'reveal'" class="views paper">
        <button v-if="canDecorate" :aria-pressed="decorated" @click="toggleDecoration">
          <Flower2 />摆件
        </button>
        <button
          v-if="work.clay.opening && ['throw', 'trim'].includes(stage)"
          :aria-pressed="measures"
          @click="measures = !measures"
        >
          <Ruler />尺寸
        </button>
        <button @click="view('front')"><SquareDashedBottom />正视</button>
        <button @click="view('top')"><CircleDot />俯视</button>
        <button @click="view('home')"><Scan />回正</button>
      </div>
      <button v-if="stage !== 'kiln' && stage !== 'reveal'" class="spin paper" @click="toggleWheel">
        <Pause v-if="spinning" /><Play v-else />{{ spinning ? '暂停转盘' : '启动转盘' }}
      </button>
      <div v-if="['throw', 'trim', 'glaze'].includes(stage)" class="dock">
        <div class="tools paper">
          <button
            v-if="stage === 'throw'"
            class="held body-choice"
            aria-label="选择泥料"
            title="选择泥料"
            @click="choosingClay = true"
          >
            <Hand /><span>{{ materials[work.body]?.name ?? '红陶泥' }}<ChevronDown :size="12" /></span>
          </button>
          <template v-if="stage === 'trim'">
            <button @click="enter('throw')"><ArrowLeft />拉坯</button>
            <button :class="{ held: trimTool === 'sponge' }" @click="trimTool = 'sponge'">
              <Eraser />海绵
            </button>
            <button :class="{ held: trimTool === 'knife' }" @click="trimTool = 'knife'">
              <PenTool />刻刀
            </button>
            <button :disabled="work.cut" @click="cut"><Slice />{{ work.cut ? '已切底' : '切底' }}</button>
          </template>
          <template v-if="stage === 'glaze'">
            <button :class="{ held: paintTool === 'dip' }" @click="paintTool = 'dip'"><Waves />浸釉</button>
            <button :class="{ held: paintTool === 'brush' }" @click="paintTool = 'brush'">
              <Brush />笔刷
            </button>
            <button :class="{ held: paintTool === 'erase' }" @click="paintTool = 'erase'">
              <Eraser />擦除
            </button>
          </template>
          <div class="divider"></div>
          <button :disabled="!past" @click="undo" title="撤销 (Ctrl+Z)"><Undo2 />撤销</button>
          <button :disabled="!future" @click="redo" title="重做 (Ctrl+Shift+Z)"><Redo2 />重做</button>
          <button v-if="stage === 'throw'" :disabled="!past && !work.clay.opening" @click="reset">
            <RotateCcw />重置
          </button>
        </div>
        <button
          v-if="stage === 'throw'"
          class="primary"
          :disabled="work.clay.opening < 1"
          @click="enter('trim')"
        >
          修坯 <ArrowRight />
        </button>
        <button v-if="stage === 'trim'" class="primary" @click="enter('bisque')">定型 <ArrowRight /></button>
        <button v-if="stage === 'glaze'" class="primary" @click="enter('kiln')">入窑 <ArrowRight /></button>
      </div>
      <div v-if="stage === 'bisque'" class="dock paper firing">
        素烧定型 <progress :value="heat" max="1"></progress>
        <button @click="skip">跳过</button>
      </div>
      <div v-if="stage === 'kiln'" class="dock paper firing">
        {{ heat < 0.67 ? '窑火升温' : '静候冷却' }} <progress :value="heat" max="1"></progress>
        <button @click="skip">跳过</button>
      </div>
      <div v-if="stage === 'reveal'" class="dock">
        <button class="primary" @click="enter('admire')">开窑 <ArrowRight /></button>
      </div>
      <Finish
        v-if="stage === 'admire'"
        v-model="name"
        :saved="saved"
        :result="result"
        :placeholder="order?.title ?? '无题'"
        :visiting="visiting"
        :busy="busy"
        @collect="collect"
        @next="nextOrder"
        @restart="restart()"
        @leave="leaveArt"
        @duplicate="duplicate"
        @download="download"
        @model="model"
      />
      <output
        v-if="measures && work.clay.opening > 0 && ['throw', 'trim'].includes(stage)"
        class="readout paper"
        >高 {{ dims.height.toFixed(1) }} cm　口径 {{ dims.mouth.toFixed(1) }} cm<small v-if="advice">{{
          advice
        }}</small></output
      >
    </template>
  </main>
</template>

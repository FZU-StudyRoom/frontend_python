<script setup>
import { computed, ref } from 'vue'
import Modal from './Modal.vue'

const props = defineProps({
  zones: { type: Array, default: () => [] },
  counts: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['close', 'select'])
const enlarged = ref(false)
const failed = ref(false)
const mapUrl = `${import.meta.env.BASE_URL}zone-map.png`

// 坐标基于 public/zone-map.png 的原始像素尺寸 1396 × 714。
const hotspots = [
  { name: 'A1', rect: [0, 283, 34, 180] },
  { name: 'A2', points: '101,163 129,192 38,282 10,253' },
  { name: 'A3', rect: [134, 153, 180, 40] },
  { name: 'B1', rect: [314, 43, 50, 150] },
  { name: 'B2', rect: [524, 3, 130, 31] },
  { name: 'B3', rect: [654, 33, 50, 160] },
  { name: 'C1', rect: [704, 153, 240, 40] },
  { name: 'C2', rect: [864, 503, 80, 40] },
  { name: 'C3', rect: [794, 503, 50, 40] },
  { name: 'C4', rect: [714, 503, 50, 40] },
  { name: 'D1', rect: [1159, 313, 40, 40] },
  { name: 'D2', rect: [1159, 353, 40, 40] },
  { name: 'D3', rect: [1295, 43, 40, 119] },
  { name: 'D4', rect: [1295, 183, 40, 71] },
  { name: 'D5', rect: [1301, 572, 34, 71] },
  { name: 'D6', rect: [955, 543, 34, 71] },
  { name: 'D7', rect: [1074, 503, 80, 36] },
  { name: 'D8', rect: [1171, 503, 80, 36] },
  { name: 'D9', rect: [1159, 273, 40, 40] },
  { name: 'D10', rect: [1105, 396, 94, 31] },
  { name: 'D11', rect: [1105, 274, 40, 122] },
  { name: 'H1', rect: [188, 543, 50, 59] },
  { name: 'H2', rect: [154, 543, 34, 50] },
]

const activeZones = computed(() => new Set(props.zones))
const isActive = name => activeZones.value.has(name)
const available = name => props.counts?.[name]?.available ?? 0
function zoneState(name) {
  if (!isActive(name)) return 'inactive'
  return available(name) > 0 ? 'available' : 'full'
}
function zoneLabel(name) {
  return isActive(name)
    ? `${name} 区，可约 ${available(name)} 个书柜，点击进入`
    : `${name} 区，暂无可选书柜`
}
function choose(name) {
  if (isActive(name)) emit('select', name)
}
</script>

<template>
  <Modal title="选择自习室区域" class="zone-map-dialog" @close="$emit('close')">
    <div class="map-toolbar">
      <span>{{ zones.length ? '点击图中区域，进入该区选柜' : '暂无可选区域' }}</span>
      <button class="text-button" :disabled="failed" :aria-pressed="enlarged" @click="enlarged = !enlarged">{{ enlarged ? '适应窗口' : '放大查看' }}</button>
    </div>
    <p v-if="failed" class="inline-warning" role="alert">图片加载失败，请关闭后重试。</p>
    <div v-else class="map-viewport" tabindex="0" aria-label="自习室分区平面图，放大后可滚动查看">
      <div :class="['map-canvas', { enlarged }]">
        <img :src="mapUrl" alt="自习室分区平面图" @error="failed = true">
        <svg class="zone-overlay" viewBox="0 0 1396 714" preserveAspectRatio="none" aria-label="可点击的分区">
          <g
            v-for="z in hotspots"
            :key="z.name"
            :class="['zone-hotspot', zoneState(z.name), { active: isActive(z.name) }]"
            :tabindex="isActive(z.name) ? 0 : undefined"
            role="button"
            :aria-label="zoneLabel(z.name)"
            :aria-disabled="!isActive(z.name)"
            @click="choose(z.name)"
            @keydown.enter.prevent="choose(z.name)"
            @keydown.space.prevent="choose(z.name)"
          >
            <title>{{ zoneLabel(z.name) }}</title>
            <rect v-if="z.rect" :x="z.rect[0]" :y="z.rect[1]" :width="z.rect[2]" :height="z.rect[3]" />
            <polygon v-else :points="z.points" />
          </g>
        </svg>
      </div>
    </div>
    <div v-if="!failed && zones.length" class="map-legend">
      <span><i class="legend-swatch available"></i>有可预约书柜</span>
      <span><i class="legend-swatch full"></i>暂无可预约书柜</span>
    </div>
  </Modal>
</template>

<style scoped>
:global(.zone-map-dialog){width:min(960px,calc(100% - 32px))}
.map-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;font-size:12px;color:#89958e}
.map-toolbar button{min-height:44px}
.map-viewport{overflow:auto;max-height:60dvh;background:#f5f7f4;border:1px solid var(--border);border-radius:10px}
.map-canvas{position:relative;width:100%;aspect-ratio:1396/714;background:#fff}
.map-canvas.enlarged{width:220%}
.map-canvas img{display:block;width:100%;height:100%;object-fit:contain;user-select:none}
.zone-overlay{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.zone-hotspot rect,.zone-hotspot polygon{fill:transparent;stroke:transparent;stroke-width:2;vector-effect:non-scaling-stroke;pointer-events:none;transition:fill .12s ease,stroke .12s ease}
.zone-hotspot.available rect,.zone-hotspot.available polygon{fill:rgba(20,107,87,.22);stroke:rgba(20,107,87,.48)}
.zone-hotspot.full rect,.zone-hotspot.full polygon{fill:rgba(107,125,116,.15);stroke:rgba(107,125,116,.34)}
.zone-hotspot.inactive rect,.zone-hotspot.inactive polygon{fill:rgba(37,60,52,.03);stroke:rgba(37,60,52,.14);stroke-dasharray:4 3}
.zone-hotspot.active{pointer-events:all;cursor:pointer}
.zone-hotspot.active rect,.zone-hotspot.active polygon{pointer-events:all}
.zone-hotspot.available.active:hover rect,.zone-hotspot.available.active:hover polygon,.zone-hotspot.available.active:focus-visible rect,.zone-hotspot.available.active:focus-visible polygon{fill:rgba(20,107,87,.32);stroke:#146b57}
.zone-hotspot.full.active:hover rect,.zone-hotspot.full.active:hover polygon,.zone-hotspot.full.active:focus-visible rect,.zone-hotspot.full.active:focus-visible polygon{fill:rgba(107,125,116,.24);stroke:#6b7d72}
.zone-hotspot.active:focus-visible{outline:none}
.map-legend{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin-top:10px;font-size:12px;color:#6b7d72}
.map-legend span{display:inline-flex;align-items:center;gap:6px}
.legend-swatch{width:14px;height:14px;border-radius:4px;border:1px solid transparent}
.legend-swatch.available{background:rgba(20,107,87,.24);border-color:rgba(20,107,87,.48)}
.legend-swatch.full{background:rgba(107,125,116,.18);border-color:rgba(107,125,116,.38)}
</style>

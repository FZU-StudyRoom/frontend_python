<script setup>
import { computed, reactive, ref, onMounted } from 'vue'
import { api } from '../lib/api'
import { notify } from '../lib/feedback'

const schedule = reactive({ short_term: [], long_term: [], admin_term: [] })
const loading = ref(true), busy = ref(false), error = ref(''), drag = ref(null)

const MONTHS = [10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const lanes = computed(() => [
  { key: 'admin_term', title: '管理员 / 学年', tone: 'admin', nodes: schedule.admin_term },
  { key: 'long_term', title: '长期预约', tone: 'long', nodes: schedule.long_term },
  { key: 'short_term', title: '短期预约', tone: 'short', nodes: schedule.short_term },
])

function toNodes(list) {
  return (list || []).map(([month, day]) => ({ month, day }))
}
async function load() {
  loading.value = true; error.value = ''
  try {
    const data = await api.schedule()
    schedule.short_term = toNodes(data.short_term)
    schedule.long_term = toNodes(data.long_term)
    schedule.admin_term = toNodes(data.admin_term || [[9, 30]])
  } catch (e) { error.value = e.message }
  finally { loading.value = false }
}

function daysInMonth(month) {
  return new Date(2000, Number(month), 0).getDate()
}
function position(node) {
  const index = MONTHS.indexOf(Number(node.month))
  if (index < 0) return 0
  const days = daysInMonth(node.month)
  return ((index + (Number(node.day) - 1) / days) / 12) * 100
}
function nodeStyle(node) {
  const percent = position(node)
  const transform = percent > 96 ? 'translate(-100%, -50%)' : percent < 4 ? 'translate(0, -50%)' : 'translate(-50%, -50%)'
  return { left: percent + '%', transform }
}
function percentToDate(percent) {
  const p = Math.min(0.999999, Math.max(0, percent))
  const index = Math.min(11, Math.floor(p * 12 + 1e-9))
  const month = MONTHS[index]
  const days = daysInMonth(month)
  const within = p * 12 - index
  const day = Math.min(days, Math.max(1, Math.floor(within * days) + 1))
  return { month, day }
}
function dateExists(key, month, day, exceptIndex = -1) {
  return schedule[key].some((node, index) => index !== exceptIndex
    && Number(node.month) === month && Number(node.day) === day)
}
function addAt(event, lane) {
  if (lane.key === 'admin_term' || event.target.closest('.timeline-node')) return
  const rect = event.currentTarget.getBoundingClientRect()
  const { month, day } = percentToDate((event.clientX - rect.left) / rect.width)
  if (dateExists(lane.key, month, day)) { notify('这个日期已经有节点了', 'error'); return }
  schedule[lane.key].push({ month, day })
}
function removeNode(key, index) {
  schedule[key].splice(index, 1)
}
function startDrag(event, key, index) {
  if (event.target.closest('.node-remove')) return
  event.preventDefault()
  event.stopPropagation()
  const track = event.currentTarget.parentElement
  const rect = track.getBoundingClientRect()
  const pointerPercent = ((event.clientX - rect.left) / rect.width) * 100
  const offset = position(schedule[key][index]) - pointerPercent
  drag.value = { key, index, track, pointerId: event.pointerId, offset }
  event.currentTarget.setPointerCapture?.(event.pointerId)
}
function moveDrag(event) {
  const current = drag.value
  if (!current || current.pointerId !== event.pointerId) return
  const rect = current.track.getBoundingClientRect()
  const percent = ((event.clientX - rect.left) / rect.width) * 100 + current.offset
  const { month, day } = percentToDate(percent / 100)
  if (dateExists(current.key, month, day, current.index)) return
  const node = schedule[current.key]?.[current.index]
  if (node) { node.month = month; node.day = day }
}
function endDrag(event) {
  const current = drag.value
  if (!current) return
  if (event.pointerId === current.pointerId) {
    try { event.currentTarget.releasePointerCapture?.(current.pointerId) } catch {}
    drag.value = null
  }
}
function validate(list, label) {
  if (!list.length) throw new Error(`${label}预约至少需要一个节点`)
  const seen = new Set()
  const cleaned = list.map(node => {
    const month = Number(node.month), day = Number(node.day)
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new Error(`${label}预约的月份必须在 1–12 之间`)
    if (!Number.isInteger(day) || day < 1 || day > daysInMonth(month)) throw new Error(`${label}预约的日期不合法`)
    const key = `${month}-${day}`
    if (seen.has(key)) throw new Error(`${label}预约有重复节点`)
    seen.add(key)
    return [month, day]
  })
  return cleaned.sort((a, b) => a[0] - b[0] || a[1] - b[1])
}
async function save() {
  busy.value = true
  try {
    const data = await api.updateSchedule({
      short_term: validate(schedule.short_term, '短期'),
      long_term: validate(schedule.long_term, '长期'),
      admin_term: validate(schedule.admin_term, '管理员'),
    })
    schedule.short_term = toNodes(data.short_term)
    schedule.long_term = toNodes(data.long_term)
    schedule.admin_term = toNodes(data.admin_term)
    notify('时间节点已更新；之后的新预约和续约按新节点计算')
  } catch (e) { notify(e.message, 'error') }
  finally { busy.value = false }
}

onMounted(load)
</script>

<template>
  <section class="page-heading admin-heading">
    <div><h1>时间节点</h1><p>管理员学年 10/1—9/30；长期和短期按各自节点续约。</p></div>
    <div class="button-row"><button class="secondary" :disabled="loading || busy" @click="load">重新加载</button><button class="primary" :disabled="loading || busy" @click="save">{{ busy ? '保存中…' : '保存节点' }}</button></div>
  </section>

  <div v-if="error" class="error-panel" role="alert"><p>{{ error }}</p><button class="secondary" @click="load">重新加载</button></div>
  <div v-else-if="loading" class="loading-panel" role="status"><span class="spinner"></span>正在加载时间节点…</div>
  <template v-else>
    <p class="inline-warning schedule-note">管理员泳道只有一个学年结束节点，直接拖动；长期/短期可点击空白处添加、拖动调整、点 × 删除。2/29 节点在平年按 2/28 到期。保存后只影响之后的新预约和续约，已有有效预约不追溯修改。</p>

    <section class="white-card schedule-timeline">
      <header class="schedule-section-head"><div><h2>学年时间轴</h2><small>10 月—次年 9 月；管理员节点默认 9/30，10/1 续约下一学年。</small></div></header>
      <div class="timeline-scroll">
        <div class="timeline-canvas">
          <div class="month-axis">
            <span v-for="(month, index) in MONTHS" :key="month" :style="{ left: (index / 12 * 100) + '%' }">{{ month }}月</span>
          </div>
          <div v-for="lane in lanes" :key="lane.key" class="lane">
            <div class="lane-label">{{ lane.title }}</div>
            <div :class="['lane-track', { 'no-add': lane.key === 'admin_term' }]" @click="addAt($event, lane)">
              <i v-for="m in 12" :key="m" class="lane-tick" :style="{ left: ((m - 1) / 12 * 100) + '%' }"></i>
              <span
                v-for="(node, index) in lane.nodes"
                :key="index"
                :class="['timeline-node', lane.tone]"
                :style="nodeStyle(node)"
                :title="`${node.month} 月 ${node.day} 日 23:59 到期；拖动调整，点 × 删除`"
                @pointerdown="startDrag($event, lane.key, index)"
                @pointermove="moveDrag($event)"
                @pointerup="endDrag($event)"
                @pointercancel="endDrag"
              >
                {{ node.month }}/{{ node.day }}
                <button v-if="lane.key !== 'admin_term'" class="node-remove" type="button" aria-label="删除节点" @pointerdown.stop @click.stop="removeNode(lane.key, index)">×</button>
              </span>
            </div>
          </div>
        </div>
      </div>
      <p class="timeline-legend">管理员节点固定为学年结束日；长期/短期节点按当前预约类型决定续约点。</p>
    </section>
  </template>
</template>

<style scoped>
.schedule-note{margin-bottom:16px}
.schedule-timeline{padding:22px}
.schedule-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:16px}
.schedule-section-head h2{font-size:16px;margin-bottom:4px}
.schedule-section-head small{font-size:11px;color:var(--muted);line-height:1.5}
.timeline-scroll{overflow-x:auto;padding-bottom:6px}
.timeline-canvas{min-width:760px}
.month-axis{position:relative;height:22px;margin:0 0 8px 104px;color:#89958e;font-size:10px}
.month-axis span{position:absolute;transform:translateX(-50%);white-space:nowrap}
.month-axis span:first-child{transform:none}
.lane{display:grid;grid-template-columns:96px 1fr;align-items:center;gap:8px;margin:10px 0}
.lane-label{font-size:11px;color:#536354;font-weight:600;text-align:right}
.lane-track{position:relative;height:38px;border:1px solid var(--border);border-radius:9px;background:#f6f8f3;cursor:crosshair}
.lane-track.no-add{cursor:default}
.lane-tick{position:absolute;top:0;bottom:0;border-left:1px dashed #e0e7dc;pointer-events:none}
.timeline-node{position:absolute;top:50%;display:inline-flex;align-items:center;gap:4px;padding:3px 6px 3px 8px;border-radius:999px;font-size:10px;font-weight:600;white-space:nowrap;line-height:1.5;touch-action:none;user-select:none;cursor:grab}
.timeline-node:active{cursor:grabbing}
.timeline-node.admin{background:#173e32;color:#fff;box-shadow:0 2px 6px #173e3233}
.timeline-node.long{background:#e8f0dc;color:#526d41;border:1px solid #cadcba}
.timeline-node.short{background:#fff;color:#176b55;border:1px solid #8ac5a9}
.node-remove{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;padding:0;border:0;border-radius:50%;background:#ffffff2e;color:inherit;font-size:12px;line-height:1;cursor:pointer}
.timeline-node.long .node-remove,.timeline-node.short .node-remove{background:#0000000d}
.node-remove:hover{background:#d9534f;color:#fff}
.timeline-legend{margin:14px 0 0;font-size:11px;color:#89958e;line-height:1.7}
@media(max-width:760px){.schedule-timeline{padding:16px}}
</style>

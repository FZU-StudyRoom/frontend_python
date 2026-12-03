<script setup>
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, session, setSession, logout as endSession } from '../lib/api'
import { notify } from '../lib/feedback'
import { canRenew, formatTime, levelLabel } from '../lib/rules'
import Icon from '../components/Icon.vue'
import Modal from '../components/Modal.vue'
import CodeButton from '../components/CodeButton.vue'
import CabinetCarousel from '../components/CabinetCarousel.vue'
import ZoneMap from '../components/ZoneMap.vue'
const showMap = ref(false)
const route = useRoute(), router = useRouter(), tab = computed(() => route.meta.tab)
const cabinets = ref([]), mine = ref(null), history = ref([]), total = ref(0), page = ref(1)
const loading = ref(true), error = ref(''), busy = ref(false), zone = ref(''), onlyFree = ref(false), search = ref(''), modal = ref(null)
const emailForm = reactive({ email: session.user?.email || '', verify_code: '' })
const showEmailModal = ref(false)
watch(() => emailForm.email, () => { emailForm.verify_code = '' })
function editEmail() {
  emailForm.email = ''; emailForm.verify_code = ''
  showEmailModal.value = true
}
const zones = computed(() => [...new Set(cabinets.value.map(c => c.zone || '未分区'))])
const zoneCounts = computed(() => Object.fromEntries(zones.value.map(name => {
  const items = cabinets.value.filter(c => (c.zone || '未分区') === name)
  return [name, { total: items.length, available: items.filter(c => c.res_status === 0 && (session.user?.level || 0) >= (c.min_level || 0)).length }]
})))
const shown = computed(() => cabinets.value.filter(c => (c.zone || '未分区') === zone.value && (!onlyFree.value || c.res_status === 0 && session.user.level >= c.min_level) && String(c.cab_id).includes(search.value)))
const minimum = computed(() => cabinets.value.find(c => c.cab_id === mine.value?.cab_id)?.min_level || 0)
const clock = ref(Date.now())
const renewalTimer = setInterval(() => { clock.value = Date.now() }, 1000)
onUnmounted(() => clearInterval(renewalTimer))
const renewable = computed(() => canRenew(mine.value, session.user?.level || 0, minimum.value, clock.value))
const longTermEligible = computed(() => (session.user?.level || 0) >= 1 || session.user?.is_whitelisted === true)
function position(c) { return [c.zone, c.row != null ? `${c.row} 行` : '', c.col != null ? `${c.col} 列` : ''].filter(Boolean).join(' · ') || '位置暂未标注' }
function chooseZone(name) { zone.value = name; showMap.value = false }
async function load() {
  loading.value = true; error.value = ''
  try {
    if (tab.value === 'history') { const result = await api.history(page.value); history.value = result.reservations; total.value = result.total_count }
    else if (tab.value === 'profile') {
      session.user = await api.info()
      emailForm.email = session.user.email; emailForm.verify_code = ''
    }
    else {
      const [all, current, user] = await Promise.all([api.cabinets(), api.mine(), api.info()])
      session.user = user
      cabinets.value = all; mine.value = current; session.reservation = current
      if (!zones.value.includes(zone.value)) zone.value = zones.value[0] || ''
    }
  } catch (e) { error.value = e.message }
  finally { loading.value = false }
}
async function action() {
  busy.value = true
  try {
    if (modal.value.type === 'reserve') await api.reserve(modal.value.cabinet.cab_id)
    else if (modal.value.type === 'cancel') await api.cancel()
    else await api.renew()
    modal.value = null; notify('操作成功'); await load()
  } catch (e) { notify(e.message, 'error'); if (e.status === 409) { modal.value = null; await load() } }
  finally { busy.value = false }
}
async function saveEmail() {
  busy.value = true
  try {
    setSession(await api.updateEmail({ ...emailForm }))
    emailForm.email = session.user.email; emailForm.verify_code = ''
    showEmailModal.value = false
    notify('邮箱已更新，登录状态已同步')
  }
  catch (e) { notify(e.message, 'error') }
  finally { busy.value = false }
}
async function flip(delta) { page.value += delta; await load() }
onMounted(load)
</script>
<template>
  <div v-if="error" class="error-panel" role="alert"><Icon name="lock" /><p>{{ error }}</p><button class="secondary" @click="load">重新加载</button></div>
  <div v-else-if="loading" class="loading-panel" role="status"><span class="spinner"></span>正在加载你的空间…</div>
  <template v-else>
    <template v-if="tab === 'cabinets'">
      <div class="cabinet-selectors">
        <button class="zone-map-button" @click="showMap = true"><Icon name="grid" :size="16" />选择区域<span class="zone-map-current">{{ zone || '未选择' }}<template v-if="zone"> · 可约 {{ zoneCounts[zone]?.available ?? 0 }}</template></span></button>
        <details class="cabinet-filter-menu">
          <summary><Icon name="search" :size="16" />查找<span v-if="onlyFree || search" class="filter-active-dot" aria-label="已启用查找条件"></span></summary>
          <div class="cabinet-filter-options"><label>查找柜号<input v-model.trim="search" aria-label="按柜号查找" placeholder="输入柜号" type="search"></label><label class="free-toggle"><input v-model="onlyFree" type="checkbox">只看可预约</label><button v-if="search || onlyFree" class="text-button" @click="search = ''; onlyFree = false">清除条件</button></div>
        </details>
      </div>
      <div v-if="!shown.length" class="empty-panel"><Icon name="box" :size="36" /><h3>暂无符合条件的柜子</h3><p>试试其他区域或调整查找条件。</p></div>
      <section v-if="shown.length" class="cabinet-group"><div class="group-heading"><span>{{ zone }}</span><small>可约 {{ zoneCounts[zone]?.available ?? 0 }} / 共 {{ zoneCounts[zone]?.total ?? 0 }} 个柜子</small></div><CabinetCarousel :items="shown" :name="zone" :level="session.user?.level || 0" :reserved="!!mine" @reserve="cabinet => modal = { type: 'reserve', cabinet }" /></section>
      <p class="page-note"><Icon name="shield" :size="15" />{{ mine ? '你已有有效预约，请先取消当前预约再选柜。' : '每人同一时间可预约一个柜子，预约资格以系统校验为准。' }}</p>
    </template>
    <template v-if="tab === 'reservation'">
      <div v-if="!mine" class="empty-panel big"><Icon name="calendar" :size="44" /><h2>为你的日常留个位置</h2><p>目前没有有效预约，去选一个合适的柜子吧。</p><RouterLink class="primary" to="/cabinets">去选柜<Icon name="arrow" :size="17" /></RouterLink></div>
      <section v-else class="reservation-card"><div class="reservation-card-top"><span class="eyebrow">YOUR RESERVED SPACE</span><span class="badge">{{ mine.res_type === 1 ? '长期预约' : '普通预约' }}</span></div><span class="big-cabinet">{{ String(mine.cab_id).padStart(2,'0') }}<small>号柜</small></span><p>{{ position(mine) }}</p><dl><div><dt>开始时间</dt><dd>{{ formatTime(mine.start_time) }}</dd></div><div><dt>{{ mine.res_type === 1 ? '预约期限' : '到期时间' }}</dt><dd>{{ mine.res_type === 1 && !mine.end_time ? '长期使用 · 无截止时间' : formatTime(mine.end_time) }}</dd></div></dl><p class="inline-info">{{ mine.res_type === 1 ? '长期预约无需续约，请保持柜内整洁。' : session.user.level < minimum ? '当前等级不满足柜子要求，请在截止时间前清空并取消预约。' : (longTermEligible ? '你已具备长期预约资格，到期后可在 3 天宽限期内续约为长期预约。' : '普通预约在到期后 3 天内可续约，每次延长 61 天。') }}</p><div class="button-row"><button class="secondary danger-text" @click="modal = { type: 'cancel' }">取消预约</button><button v-if="mine.res_type === 0" class="primary" :disabled="!renewable" @click="modal = { type: 'renew' }">{{ renewable ? (longTermEligible ? '续约为长期预约' : '续约 61 天') : '暂不可续约' }}</button></div></section>
    </template>
    <template v-if="tab === 'history'"><div v-if="!history.length" class="empty-panel big"><Icon name="history" :size="40" /><h3>还没有历史记录</h3><p>结束后的预约会记录在这里。</p></div><article v-for="(item,index) in history" :key="index" class="history-card"><span class="history-icon"><Icon name="box" :size="24" /></span><div><h3>{{ item.cab_id }} 号柜 <span class="badge neutral">{{ item.res_type === 1 ? '长期' : '普通' }}</span></h3><p>开始 {{ formatTime(item.start_time) }}</p><p>结束 {{ formatTime(item.end_time) }}</p></div><span class="history-ended">已结束</span></article><div v-if="total > 0" class="pagination"><span>共 {{ total }} 条</span><button class="secondary" :disabled="page === 1" @click="flip(-1)">上一页</button><strong>{{ page }}</strong><button class="secondary" :disabled="page * 10 >= total" @click="flip(1)">下一页</button></div></template>
    <template v-if="tab === 'profile'">
      <section class="white-card account-card">
        <header class="account-heading"><span class="avatar large">{{ session.user.email?.[0]?.toUpperCase() }}</span><div><h2>个人信息</h2><span class="badge">{{ levelLabel(session.user.level) }}</span></div></header>
        <dl class="account-details">
          <div class="account-row"><dt>图书馆借阅号</dt><dd><strong>{{ session.user.s_id }}</strong><p class="student-id-help">若需修改借阅号，请联系管理员</p></dd></div>
          <div class="account-row"><dt>邮箱</dt><dd class="account-email"><span>{{ session.user.email }}</span><button class="text-button" aria-label="修改邮箱" @click="editEmail">修改</button></dd></div>
        </dl>
        <button class="secondary full" :disabled="busy" @click="endSession(router)"><Icon name="logout" :size="17" />退出登录</button>
      </section>
    </template>
  </template>
  <Modal v-if="showEmailModal" title="修改邮箱" :busy="busy" @close="!busy && (showEmailModal = false)">
    <form @submit.prevent="saveEmail">
      <label>新邮箱<input v-model.trim="emailForm.email" type="email" autocomplete="email" required maxlength="255" :disabled="busy" placeholder="请输入新邮箱"></label>
      <label>新邮箱验证码<div class="input-with-button"><input v-model.trim="emailForm.verify_code" autocomplete="one-time-code" inputmode="numeric" required maxlength="255" :disabled="busy" placeholder="请输入验证码"><CodeButton :email="emailForm.email" /></div></label>
      <div class="modal-actions"><button type="button" class="secondary" :disabled="busy" @click="showEmailModal = false">取消</button><button class="primary" :disabled="busy || emailForm.email === session.user.email">{{ busy ? '保存中…' : '保存' }}</button></div>
    </form>
  </Modal>
  <ZoneMap v-if="showMap" :zones="zones" :counts="zoneCounts" @close="showMap = false" @select="chooseZone" />
  <Modal v-if="modal" :title="modal.type === 'reserve' ? '确认预约' : modal.type === 'cancel' ? '取消当前预约？' : '确认续约'" :busy="busy" @close="modal = null"><template v-if="modal.type === 'reserve'"><div class="confirm-cabinet"><Icon name="box" :size="35" /><strong>{{ modal.cabinet.cab_id }} 号柜</strong><p>{{ position(modal.cabinet) }}</p></div><p class="muted">预约类型和截止时间由系统根据你的资格确定。预约成功后，可在「我的预约」中查看。</p></template><p v-else class="muted">{{ modal.type === 'cancel' ? '请先取走柜内所有物品。取消后柜子将立即释放，其他同学可以预约。' : (longTermEligible ? '确认后本次预约将转为长期预约，不再设置截止时间。' : '确认后在原截止时间基础上延长 61 天。') }}</p><div class="modal-actions"><button class="secondary" :disabled="busy" @click="modal = null">再想想</button><button :class="modal.type === 'cancel' ? 'danger' : 'primary'" :disabled="busy" @click="action">{{ busy ? '处理中…' : '确认' }}</button></div></Modal>
</template>

<style scoped>
.account-card{padding:24px}
.account-heading{display:flex;align-items:center;gap:14px}
.account-heading h2{font-size:18px;margin-bottom:8px}
.account-details{margin:22px 0}
.account-row{display:flex;align-items:baseline;gap:16px;padding:16px 0;border-top:1px solid var(--border);font-size:13px}
.account-row dt{flex:0 0 84px;color:#89958e}
.account-row dd{flex:1;min-width:0;margin:0;overflow-wrap:anywhere}
.account-row strong{font-weight:500}
.student-id-help{font-size:12px;color:#89958e;line-height:1.6;margin-top:6px}
.account-email{display:flex;align-items:baseline;gap:8px}
.account-email>span{flex:1;min-width:0}
.account-email .text-button{flex-shrink:0;padding:4px;min-height:36px}
@media(max-width:370px){.account-card{padding:18px}.account-row{gap:10px}}
.cabinet-selectors{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.zone-map-button{display:flex;align-items:center;justify-content:center;gap:6px;flex:1;min-width:0;min-height:44px;padding:10px 12px;border:1px solid #dfe6df;border-radius:8px;background:#fff;color:#536354;font-size:13px}
.zone-map-button:hover{background:#edf4e8}
.zone-map-current{color:var(--green);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cabinet-filter-menu{position:relative;flex-shrink:0}
.cabinet-filter-menu summary{display:flex;align-items:center;justify-content:center;gap:7px;min-height:44px;padding:10px 14px;border:1px solid #dfe6df;border-radius:8px;background:#fff;color:#536354;font-size:13px;cursor:pointer;list-style:none}
.cabinet-filter-menu summary::-webkit-details-marker{display:none}
.cabinet-filter-menu summary:focus-visible{outline:3px solid #8ac5a9;outline-offset:3px}
.cabinet-filter-menu[open] summary{background:#edf4e8;border-color:#b7c9a7}
.filter-active-dot{height:6px;width:6px;border-radius:50%;background:var(--green)}
.cabinet-filter-options{position:absolute;right:0;top:calc(100% + 8px);z-index:5;width:240px;max-width:calc(100vw - 32px);padding:16px;display:flex;flex-direction:column;gap:16px;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 8px 24px #203a311a}
.cabinet-filter-options label{font-size:12px}
.cabinet-filter-options input[type=search]{font-size:16px}
.cabinet-filter-options .free-toggle{font-size:12px;white-space:nowrap}
.cabinet-filter-options .text-button{align-self:flex-start;padding:0;min-height:32px}
.cabinet-group{margin-top:14px}
.group-heading{margin-bottom:4px}
.page-note{margin-top:16px;font-size:11px}
</style>

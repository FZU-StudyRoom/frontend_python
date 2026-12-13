// Fallback used only if the schedule API is unavailable; keep in sync with
// backend_python/utils/time_utils.py.
export const SHORT_TERM_SCHEDULE = [[2, 1], [3, 1], [5, 1], [7, 15], [9, 15], [11, 1]]
export const LONG_TERM_SCHEDULE = [[3, 1], [5, 1], [7, 15], [9, 15]]
export const ADMIN_SCHEDULE = [[9, 30]]

const levelNames = ['普通学生', '志愿者', '自习室团队干事', '系统管理员', '管理员']
export function levelLabel(level) {
  return levelNames[level] ? `Lv.${level} · ${levelNames[level]}` : `Lv.${level}`
}

export function compactFilters(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value !== null && value !== undefined))
}
export function parseLocalTime(value) {
  if (!value) return null
  // Backend returns Shanghai wall time without an offset.
  return new Date(/[zZ]$|[+-]\d{2}:\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}+08:00`)
}
export function canRenew(reservation, level, minimum = 0, now = Date.now()) {
  const end = parseLocalTime(reservation?.end_time)?.getTime()
  return !!reservation && Number.isFinite(end) && now >= end && now <= end + 3 * 86400000 && level >= minimum
}
export function reservationType(level = 0, isWhitelisted = false) {
  if (Number(level) >= 2) return 2
  return Number(level) >= 1 || isWhitelisted ? 1 : 0
}
export function reservationTypeLabel(type) {
  return type === 2 ? '管理员学年预约' : type === 1 ? '长期预约' : '普通预约'
}
export function nextScheduleEnd(base = new Date(), resType = 0, schedule = null) {
  const date = base instanceof Date ? base : parseLocalTime(base)
  if (!date || Number.isNaN(date.getTime())) return ''
  const type = Number(resType) || 0
  const year = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(date))
  const configured = schedule ? (type === 2 ? schedule.admin_term : type === 1 ? schedule.long_term : schedule.short_term) : null
  const fallback = type === 2 ? ADMIN_SCHEDULE : type === 1 ? LONG_TERM_SCHEDULE : SHORT_TERM_SCHEDULE
  const nodes = configured?.length ? configured : fallback
  const candidates = []
  for (const nodeYear of [year, year + 1]) {
    for (const [month, day] of nodes) {
      // 2/29 means the end of February: 2/28 in non-leap years.
      const maxDay = new Date(Date.UTC(nodeYear, month, 0)).getUTCDate()
      // Node days end at 23:59:59 Asia/Shanghai.
      const node = Date.UTC(nodeYear, month - 1, Math.min(day, maxDay), 15, 59, 59)
      if (node > date.getTime()) candidates.push(node)
    }
  }
  if (!candidates.length) return ''
  return new Date(Math.min(...candidates)).toISOString().slice(0, 10)
}
export function formatTime(value) {
  const date = parseLocalTime(value)
  if (!date || Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(date)
}
export function errorMessage(payload) {
  const detail = payload?.message ?? payload?.detail
  if (Array.isArray(detail)) return detail.map(item => `${(item.loc || []).filter(x => !['body', 'query'].includes(x)).join('.')}: ${item.msg}`).join('；')
  return typeof detail === 'string' ? detail : '请求失败，请稍后重试'
}

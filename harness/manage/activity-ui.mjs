import { studioTranslator } from './studio-language.mjs'

const activityVi=Object.freeze({
  "Activity": "Nhật ký cuộc gọi",
  "Local handset · Current studio session": "Điện thoại nội bộ · Phiên Studio hiện tại",
  "Refresh": "Làm mới",
  "Activity views": "Các trang theo dõi",
  "Call logs": "Nhật ký cuộc gọi",
  "Metrics": "Chỉ số",
  "Integrations": "Tích hợp",
  "Call filters": "Bộ lọc cuộc gọi",
  "Period": "Khoảng thời gian",
  "All recorded calls": "Tất cả cuộc gọi",
  "Last 24 hours": "24 giờ qua",
  "Last 7 days": "7 ngày qua",
  "Last 30 days": "30 ngày qua",
  "Assistant": "Trợ lý",
  "Channel": "Kênh",
  "Status": "Trạng thái",
  "Selected call": "Cuộc gọi đang xem",
  "Provider setup": "Cấu hình nhà cung cấp",
  "Delivery history": "Lịch sử đồng bộ",
  "Export JSON": "Xuất JSON",
  "All assistants": "Tất cả trợ lý",
  "All channels": "Tất cả kênh",
  "All statuses": "Tất cả trạng thái",
  "Close": "Đóng",
  "Call review": "Chi tiết cuộc gọi",
  "Reference": "Mã tham chiếu",
  "Started": "Bắt đầu",
  "Ended": "Kết thúc",
  "Turns": "Lượt thoại",
  "Duration": "Thời lượng",
  "Call review views": "Các thẻ chi tiết cuộc gọi",
  "No calls match these filters.": "Không có cuộc gọi khớp với bộ lọc.",
  "No calls have been recorded. Start a call and refresh this view.": "Chưa có nhật ký cuộc gọi. Hãy gọi thử rồi làm mới trang này.",
  "No calls match the selected period and filters.": "Không có cuộc gọi trong khoảng thời gian và bộ lọc đã chọn.",
  "Calls": "Cuộc gọi",
  "Completed": "Hoàn tất",
  "Average ended call": "Thời lượng cuộc gọi trung bình",
  "Recorded turns": "Lượt thoại đã ghi nhận",
  "Call outcomes": "Kết quả cuộc gọi",
  "Calls by channel": "Cuộc gọi theo kênh",
  "Loading activity…": "Đang tải nhật ký…",
  "Could not load activity. Try refreshing.": "Không tải được nhật ký. Hãy thử làm mới trang.",
  "Overview": "Tổng quan",
  "Timeline": "Dòng thời gian",
  "Latency": "Độ trễ",
  "Latency summary": "Tóm tắt độ trễ",
  "No spoken replies measured yet. Ask a question on the private handset.": "Chưa có mẫu độ trễ. Hãy hỏi một câu qua điện thoại nội bộ.",
  "Measured replies": "Phản hồi đã đo",
  "Average response": "Độ trễ trung bình",
  "End of speech": "Kết thúc lời nói",
  "Transcription": "Nhận dạng",
  "Decision": "Xử lý",
  "First voice audio": "Âm thanh đầu tiên",
  "Total": "Tổng",
  "Time from the last detected speech to the first audio sent to the browser. Playback and network delay are excluded.": "Tính từ lúc phát hiện người gọi ngừng nói đến khi gửi âm thanh đầu tiên cho trình duyệt. Phép đo chưa tính thời gian phát và độ trễ mạng.",
  "Individual replies": "Từng phản hồi",
  "Reply": "Phản hồi",
  "Event type": "Loại sự kiện",
  "All events": "Tất cả sự kiện",
  "Session": "Phiên",
  "Speech": "Lời nói",
  "Service": "Xử lý yêu cầu",
  "No events match this filter.": "Không có sự kiện khớp với bộ lọc.",
  "Event timeline": "Dòng thời gian sự kiện",
  "No call events were collected.": "Chưa có sự kiện cuộc gọi.",
  "Call opened": "Đã mở cuộc gọi",
  "Caller authenticated": "Đã xác thực người gọi",
  "Request rejected": "Yêu cầu bị từ chối",
  "Call access locked": "Đã khóa cuộc gọi",
  "Call ended": "Cuộc gọi đã kết thúc",
  "Call error": "Cuộc gọi gặp lỗi",
  "Caller turn finalized": "Đã ghi nhận lượt thoại",
  "Caller interrupted": "Người gọi ngắt lời",
  "First reply audio enqueued": "Đã đưa âm thanh phản hồi đầu tiên vào hàng đợi",
  "Service guidance selected": "Đã chọn hướng dẫn xử lý",
  "Readback requested approval": "Đã đọc lại để xin xác nhận",
  "Pending approval cleared": "Đã xóa yêu cầu xác nhận đang chờ",
  "Change committed": "Đã lưu thay đổi",
  "Receipt verified": "Đã kiểm tra biên nhận",
  "Receipt playback acknowledged": "Đã xác nhận phát biên nhận",
  "Outcome uncertain": "Chưa rõ kết quả",
  "Change conflicted with current state": "Thay đổi xung đột với trạng thái hiện tại",
  "Change failed": "Không lưu được thay đổi",
  "Browser": "Trình duyệt",
  "In progress": "Đang diễn ra",
  "Failed": "Thất bại",
  "Transferred": "Đã chuyển máy",
  "Busy": "Bận",
  "Rejected": "Bị từ chối",
  "Abandoned": "Đã ngắt",
  "Unknown": "Chưa rõ",
  "Pending": "Đang chờ",
  "Sent": "Đã gửi",
  "Delivered": "Đã giao",
  "Uncertain": "Chưa xác minh",
  "Blocked": "Bị chặn",
  "Disabled": "Đã tắt",
  "Provider": "Nhà cung cấp",
  "No provider information is available.": "Chưa có thông tin nhà cung cấp.",
  "Configured": "Đã cấu hình",
  "Not configured": "Chưa cấu hình",
  "Connect a business system": "Kết nối hệ thống doanh nghiệp",
  "HubSpot Free can hold follow-up tasks. Check that the integration credential has task API access in your account. ": "HubSpot Free có thể lưu việc cần xử lý. Hãy kiểm tra quyền truy cập API tác vụ của thông tin xác thực. ",
  "Odoo is optional. Configure an Odoo 19 or later instance with external API access and a receipt model. ": "Nếu dùng Odoo, hãy cấu hình Odoo 19 trở lên với quyền API ngoài và mô hình biên nhận. ",
  "No delivery events have been recorded.": "Chưa có sự kiện đồng bộ.",
  "Existing HubSpot task ID": "Mã tác vụ HubSpot hiện có",
  "Verify task": "Xác minh tác vụ",
  "Check the existing task against this receipt. No new task will be created.": "Đối chiếu tác vụ hiện tại với biên nhận này. Thao tác này chỉ đọc dữ liệu.",
  "Enter the numeric ID of an existing task.": "Nhập mã số của tác vụ hiện có.",
  "No verified match. Check the task and receipt before taking further action.": "Không tìm được kết quả khớp. Hãy kiểm tra tác vụ và biên nhận trước khi tiếp tục.",
  "HubSpot verification unavailable. No task was sent.": "Không xác minh được trên HubSpot. Chưa gửi tác vụ nào."
})

const callOutcomes = {
  active: 'In progress',
  completed: 'Completed',
  failed: 'Failed',
  transferred: 'Transferred',
  busy: 'Busy',
  rejected: 'Rejected',
  abandoned: 'Abandoned',
  unknown: 'Unknown'
}

const deliveryOutcomes = {
  pending: 'Pending',
  sent: 'Sent',
  delivered: 'Delivered',
  failed: 'Failed',
  uncertain: 'Uncertain',
  blocked: 'Blocked',
  disabled: 'Disabled',
  unknown: 'Unknown'
}

const eventLabels = {
  opened: ['Session', 'Call opened'],
  authenticated: ['Session', 'Caller authenticated'],
  rejected: ['Session', 'Request rejected'],
  locked: ['Session', 'Call access locked'],
  ended: ['Session', 'Call ended'],
  error: ['Session', 'Call error'],
  speech_final: ['Speech', 'Caller turn finalized'],
  speech_interrupted: ['Speech', 'Caller interrupted'],
  reply_enqueued: ['Speech', 'First reply audio enqueued'],
  service_guidance: ['Service', 'Service guidance selected'],
  awaiting_approval: ['Service', 'Readback requested approval'],
  invalidated: ['Service', 'Pending approval cleared'],
  committed: ['Service', 'Change committed'],
  verified: ['Service', 'Receipt verified'],
  receipt_playback_ack: ['Service', 'Receipt playback acknowledged'],
  unknown: ['Service', 'Outcome uncertain'],
  conflict: ['Service', 'Change conflicted with current state'],
  failed: ['Service', 'Change failed']
}

const timestamp = value => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : null
}

function node(tag, className, text) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

const label = (value, fallback = '—') =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 160) : fallback
const status = (value, labels) => Object.hasOwn(labels, value) ? value : 'unknown'
const quantity = value => Number.isSafeInteger(value) && value >= 0 ? value : null
const array = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []

function formatDuration(milliseconds) {
  if (milliseconds === null) return '—'
  if (milliseconds < 1000) return milliseconds + ' ms'
  const seconds = Math.round(milliseconds / 1000)
  const minutes = Math.floor(seconds / 60)
  return minutes ? minutes + 'm ' + (seconds % 60) + 's' : seconds + 's'
}

function records(payload) {
  const calls = array(payload?.calls).map(call => ({
    id: label(call.id),
    agent: label(call.agent),
    channel: label(call.channel),
    status: status(call.status, callOutcomes),
    startedAt: timestamp(call.startedAt),
    endedAt: timestamp(call.endedAt),
    turns: quantity(call.turns),
    timings: array(call.timings).filter(turn=>timingFields.every(([key])=>quantity(turn[key])!==null)),
    events: array(call.events).slice(0,100).flatMap(({kind,offsetMs}) =>
      Object.hasOwn(eventLabels,kind) && quantity(offsetMs)!==null ? [{kind,offsetMs}] : []),
    eventsOmitted: quantity(call.eventsOmitted) ?? 0,
    elapsedMs: quantity(call.elapsedMs)
  }))
  calls.sort((left, right) => (right.startedAt ?? -1) - (left.startedAt ?? -1))
  const providers = array(payload?.providers).map(provider => ({
    id: label(provider.id),
    name: label(provider.name, label(provider.id, 'Provider')),
    configured: provider.configured === true,
    detail: label(provider.detail, '')
  }))
  const providerNames = new Map(providers.map(provider => [provider.id, provider.name]))
  const sync = array(payload?.sync).map(event => ({
    id:event.id,
    reconcilable:event.provider==='hubspot' && event.status==='uncertain' && /^\d+$/.test(event.id),
    provider: providerNames.get(event.provider) ?? label(event.provider),
    status: status(event.status, deliveryOutcomes),
    at: timestamp(event.at)
  }))
  sync.sort((left, right) => (right.at ?? -1) - (left.at ?? -1))
  return { calls, providers, sync }
}

function options(select, heading, values) {
  const previous = select.value
  select.replaceChildren(new Option(heading, ''), ...values.map(([value, title]) => new Option(title, value)))
  if ([...select.options].some(option => option.value === previous)) select.value = previous
}

function chip(code, values, t) {
  const badge = node('span', 'activity-chip', t(values[code]))
  badge.dataset.outcome = code
  return badge
}

function downloadJson(payload) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }))
  link.download = 'yardline-call-activity.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

const timingFields=[
  ['endpointMs','End of speech'],['sttTailMs','Transcription'],['decisionMs','Decision'],
  ['ttsFirstMs','First voice audio'],['lastVoicedToEnqueueMs','Total']
]
function latencySummary(turns,t) {
  const wrap=node('section','latency-summary')
  wrap.append(node('h2','',t("Latency summary")))
  if(!turns.length){
    wrap.append(node('p','activity-empty',t("No spoken replies measured yet. Ask a question on the private handset.")))
    return wrap
  }
  const avg=key=>Math.round(turns.reduce((sum,t)=>sum+t[key],0)/turns.length)
  const header=node('div','timing-header')
  const details=node('div','timing-values')
  const strip=node('div','timing-strip')
  const ns='http://www.w3.org/2000/svg'
  const bar=document.createElementNS(ns,'svg')
  bar.setAttribute('viewBox','0 0 100 8')
  bar.setAttribute('preserveAspectRatio','none')
  bar.setAttribute('aria-hidden','true')
  const add=(parent,label,value)=>{
    const tile=node('div')
    tile.append(node('small','',label),node('strong','',value))
    parent.append(tile)
  }
  add(header,t("Measured replies"),String(turns.length))
  add(header,t("Average response"),avg('lastVoicedToEnqueueMs')+' ms')
  const stages=timingFields.slice(0,4)
  const total=stages.reduce((sum,[field])=>sum+avg(field),0)||1
  let left=0
  for (const [field,title] of stages){
    const width=avg(field)*100/total
    const rect=document.createElementNS(ns,'rect')
    rect.setAttribute('x',String(left))
    rect.setAttribute('width',String(width))
    rect.setAttribute('height','8')
    bar.append(rect)
    left+=width
    add(details,t(title),avg(field)+' ms')
  }
  strip.append(bar)
  wrap.append(header,strip,details,node('p','timing-note',t("Time from the last detected speech to the first audio sent to the browser. Playback and network delay are excluded.")))
  const table=node('details','timing-list')
  table.append(node('summary','',t('Individual replies')+' · '+turns.length))
  for (const [i,turn] of turns.entries()){
    const detail=node('details')
    detail.append(node('summary','',t('Reply')+' '+(i+1)+' · '+turn.lastVoicedToEnqueueMs+' ms'))
    const values=node('dl','activity-fields')
    for(const [field,label] of stages)values.append(node('dt','',t(label)),node('dd','',turn[field]+' ms'))
    detail.append(values)
    table.append(detail)
  }
  wrap.append(table)
  return wrap
}

function eventTimeline(call,t,locale) {
  const section = node('section', 'review-timeline')
  const list = node('ol', 'review-events')
  const count = node('p', 'review-count')
  count.setAttribute('role', 'status')
  const selector = document.createElement('select')
  const filter = node('label', 'review-filter', t("Event type"))
  filter.append(selector)
  options(selector, t("All events"), ['Session', 'Speech', 'Service'].map(name => [name, t(name)]))
  function render() {
    const events = call.events.filter(event => !selector.value || eventLabels[event.kind][0] === selector.value)
    list.replaceChildren()
    for (const event of events) {
      const [group, description] = eventLabels[event.kind]
      const item = node('li', 'review-event')
      item.dataset.group = group.toLowerCase()
      const title = node('div', 'review-event-title')
      title.append(node('strong', '', t(description)), node('small', '', t(group)))
      const offset = (event.offsetMs / 1000).toFixed(3)
      item.append(title, node('span', 'review-offset', '+' + offset + ' s'))
      list.append(item)
    }
    count.textContent = events.length
      ? events.length + (locale === 'vi' ? ' sự kiện' : events.length === 1 ? ' event' : ' events')
      : t("No events match this filter.")
  }
  section.append(node('h3', '', t("Event timeline")))
  if (!call.events.length) {
    section.append(node('p', 'activity-empty', t("No call events were collected.")))
    return section
  }
  section.append(filter,count,list)
  if (call.eventsOmitted) {
    section.append(node('p', 'review-count', call.eventsOmitted + (locale === 'vi' ? ' sự kiện vượt giới hạn của phiên.' : ' additional events exceeded the session limit.')))
  }
  selector.onchange = render
  render()
  return section
}

export async function mountActivity(root, api, session) {
  const locale=session?.locale
  const t=studioTranslator(locale, activityVi)
  const dateFormat = new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : undefined, { dateStyle: 'medium', timeStyle: 'short' })
  const numberFormat = new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : undefined)
  const formatTime = value => value === null ? '—' : dateFormat.format(value)
  root.classList.add('activity')
  root.innerHTML = `
    <header class="activity-header">
      <div><h1>${t("Activity")}</h1><small>${t("Local handset · Current studio session")}</small></div>
      <button class="activity-button" data-activity="refresh" type="button">${t("Refresh")}</button>
    </header>
    <nav class="activity-nav" aria-label="${t("Activity views")}">
      <button type="button" data-view="calls">${t("Call logs")}</button>
      <button type="button" data-view="metrics">${t("Metrics")}</button>
      <button type="button" data-view="integrations">${t("Integrations")}</button>
    </nav>
    <div class="activity-content">
      <p class="activity-message" role="status"></p>
      <section aria-label="${t("Call filters")}" class="activity-filters">
        <label><span>${t("Period")}</span><select data-activity="period" aria-label="${t("Period")}">
          <option value="">${t("All recorded calls")}</option>
          <option value="1">${t("Last 24 hours")}</option>
          <option value="7">${t("Last 7 days")}</option>
          <option value="30">${t("Last 30 days")}</option>
        </select></label>
        <label><span>${t("Assistant")}</span><select data-activity="agent" aria-label="${t("Assistant")}"></select></label>
        <label><span>${t("Channel")}</span><select data-activity="channel" aria-label="${t("Channel")}"></select></label>
        <label><span>${t("Status")}</span><select data-activity="status" aria-label="${t("Status")}"></select></label>
      </section>
      <section aria-label="${t("Call logs")}" data-panel="calls">
        <div class="activity-caption"><p data-activity="count"></p>
          <button class="activity-button" data-activity="export" type="button">${t("Export JSON")}</button></div>
        <div class="activity-call-layout">
          <div data-activity="calls"></div>
          <aside class="activity-inspector" aria-label="${t("Selected call")}" data-activity="inspector" hidden></aside>
        </div>
      </section>
      <section aria-label="${t("Metrics")}" data-panel="metrics" hidden>
        <div class="activity-metrics" data-activity="metrics"></div>
        <div data-activity="latency"></div>
        <div class="activity-breakdowns" data-activity="breakdowns"></div>
      </section>
      <section aria-label="${t("Integrations")}" data-panel="integrations" hidden>
        <div class="activity-providers" data-activity="providers"></div>
        <section class="activity-connect" data-activity="connect" aria-label="${t("Provider setup")}" hidden></section>
        <section class="activity-delivery">
          <h2>${t("Delivery history")}</h2>
          <div data-activity="deliveries"></div>
        </section>
      </section>
    </div>
  `
  const find = name => root.querySelector('[data-activity="' + name + '"]')
  const tabs = [...root.querySelectorAll('[data-view]')]
  if(session?.memberId && session.memberId!=='root')tabs.find(tab=>tab.dataset.view==='integrations').hidden=true
  const panels = [...root.querySelectorAll('[data-panel]')]
  const filters = root.querySelector('.activity-filters')
  const message = root.querySelector('.activity-message')
  const refresh = find('refresh')
  const inspector = find('inspector')
  const [period, agent, channel, outcome] = ['period', 'agent', 'channel', 'status'].map(find)
  options(agent, t("All assistants"), [])
  options(channel, t("All channels"), [])
  options(outcome, t("All statuses"), [])

  let state = { calls: [], providers: [], sync: [] }
  let view = ['calls', 'metrics', 'integrations'].includes(session?.activityTab) ? session.activityTab : 'calls'
  let selected
  let visible = []
  let pending = false
  let disposed = false
  let loaded = false

  function filteredCalls() {
    const after = period.value ? Date.now() - Number(period.value) * 86_400_000 : null
    return state.calls.filter(call =>
      (after === null || (call.startedAt !== null && call.startedAt >= after)) &&
      (!agent.value || call.agent === agent.value) &&
      (!channel.value || call.channel === channel.value) &&
      (!outcome.value || call.status === outcome.value))
  }

  function showDetails(call, source) {
    selected = call
    inspector.hidden = !call
    inspector.replaceChildren()
    for (const button of root.querySelectorAll('.activity-call')) {
      const expanded = Boolean(call) && button === source
      button.setAttribute('aria-expanded', String(expanded))
      if (expanded) button.dataset.selected = 'true'
      else delete button.dataset.selected
    }
    if (!call) return
    const heading = node('div', 'activity-inspector-head')
    const close = node('button', 'activity-button', t("Close"))
    close.type = 'button'
    close.onclick = () => {
      showDetails(null)
      source?.focus()
    }
    heading.append(node('h2', '', t("Call review")), close)
    const fields = node('dl', 'activity-fields')
    for (const [name, value] of [
      [t("Reference"), call.id],
      [t("Assistant"), call.agent],
      [t("Channel"), t(call.channel)],
      [t("Status"), t(callOutcomes[call.status])],
      [t("Started"), formatTime(call.startedAt)],
      [t("Ended"), formatTime(call.endedAt)],
      [t("Turns"), call.turns ?? '—'],
      [t("Duration"), formatDuration(call.elapsedMs)]
    ]) fields.append(node('dt', '', name), node('dd', '', value))
    const tabs = node('nav','review-tabs')
    tabs.setAttribute('aria-label',t("Call review views"))
    const panel = node('div', 'review-panel')
    const sections = [
      ['Overview', () => fields],
      ['Timeline', () => eventTimeline(call,t,locale)],
      ['Latency', () => latencySummary(call.timings,t)]
    ]
    for (const [title,makeSection] of sections) {
      const button = node('button', 'review-tab', t(title))
      button.type = 'button'
      button.setAttribute('aria-pressed', String(title === 'Overview'))
      button.onclick = () => {
        for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab === button))
        panel.replaceChildren(makeSection())
      }
      tabs.append(button)
    }
    panel.append(fields)
    inspector.append(heading,tabs,panel)
    if (window.matchMedia('(max-width: 1240px)').matches) inspector.scrollIntoView({ block: 'start' })
    close.focus({ preventScroll: true })
  }

  function renderCalls() {
    const list = find('calls')
    list.replaceChildren()
    find('export').disabled = !visible.length
    find('count').textContent = visible.length + (locale === 'vi' ? ' cuộc gọi' : visible.length === 1 ? ' call' : ' calls')
    if (!visible.length) {
      list.append(node('p', 'activity-empty', state.calls.length
        ? t("No calls match these filters.")
        : t("No calls have been recorded. Start a call and refresh this view.")))
      return
    }
    const columns = node('div', 'activity-columns')
    columns.setAttribute('aria-hidden', 'true')
    for (const title of [t("Assistant"), t("Started"), t("Status"), t("Duration")]) columns.append(node('span', '', title))
    list.append(columns)
    for (const call of visible) {
      const row = node('button', 'activity-call')
      row.type = 'button'
      row.setAttribute('aria-expanded', String(call === selected))
      const name = node('span', 'activity-call-name')
      name.append(node('strong', '', call.agent), node('small', '', t(call.channel)))
      row.append(name, node('span', 'activity-cell', formatTime(call.startedAt)), chip(call.status, callOutcomes, t),
        node('span', 'activity-cell', formatDuration(call.elapsedMs)))
      if (call === selected) row.dataset.selected = 'true'
      row.onclick = () => showDetails(call === selected ? null : call, row)
      list.append(row)
    }
  }

  function breakdown(title, totals) {
    const box = node('section', 'activity-chart')
    box.append(node('h2', '', title))
    const max = Math.max(1, ...totals.values())
    for (const [name, count] of totals) {
      const row = node('div', 'activity-bar')
      const meter = document.createElement('meter')
      meter.min = 0
      meter.max = max
      meter.value = count
      meter.setAttribute('aria-label', name + ' · ' + count)
      row.append(node('span', '', name), meter, node('span', '', numberFormat.format(count)))
      box.append(row)
    }
    return box
  }

  function renderMetrics() {
    find('latency').replaceChildren(latencySummary(visible.flatMap(call=>call.timings),t))
    const metrics = find('metrics')
    const charts = find('breakdowns')
    charts.replaceChildren()
    metrics.replaceChildren()
    if (!visible.length) {
      metrics.append(node('p', 'activity-empty', t("No calls match the selected period and filters.")))
      return
    }
    const durations = visible.filter(call => call.status !== 'active' && call.elapsedMs !== null)
      .map(call => call.elapsedMs)
    const turns = visible.filter(call => call.turns !== null).map(call => call.turns)
    const mean = durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null
    const totals = [
      [t("Calls"), numberFormat.format(visible.length)],
      [t("Completed"), numberFormat.format(visible.filter(call => call.status === 'completed').length)],
      [t("Average ended call"), formatDuration(mean === null ? null : Math.round(mean))],
      [t("Recorded turns"), turns.length ? numberFormat.format(turns.reduce((sum, value) => sum + value, 0)) : '—']
    ]
    for (const [title, value] of totals) {
      const metric = node('article', 'activity-metric')
      metric.append(node('p', '', title), node('strong', '', value))
      metrics.append(metric)
    }
    const byStatus = new Map()
    const byChannel = new Map()
    for (const call of visible) {
      const result = t(callOutcomes[call.status])
      byStatus.set(result, (byStatus.get(result) ?? 0) + 1)
      byChannel.set(t(call.channel), (byChannel.get(t(call.channel)) ?? 0) + 1)
    }
    charts.append(breakdown(t("Call outcomes"), byStatus), breakdown(t("Calls by channel"), byChannel))
  }

  function renderIntegrations() {
    const providers = find('providers')
    providers.replaceChildren()
    if (!state.providers.length) {
      providers.append(node('p', 'activity-empty', t("No provider information is available.")))
    }
    for (const provider of state.providers) {
      const card = node('article', 'activity-provider')
      const heading = node('h2', '', provider.name)
      const badge = node('span', 'activity-chip', provider.configured ? t("Configured") : t("Not configured"))
      badge.dataset.outcome = provider.configured ? 'completed' : 'disabled'
      card.append(heading, badge)
      if (provider.detail) card.append(node('p', '', provider.detail))
      providers.append(card)
    }
    const guide = find('connect')
    guide.replaceChildren()
    const missing = new Set(state.providers.filter(provider => !provider.configured).map(provider => provider.id))
    guide.hidden = !missing.has('hubspot') && !missing.has('odoo')
    if (!guide.hidden) {
      guide.append(node('h2', '', t("Connect a business system")))
      if (missing.has('hubspot')) {
        const link = node('a', '', 'HubSpot task API')
        link.href = 'https://developers.hubspot.com/docs/api-reference/legacy/crm/activities/tasks/guide'
        link.target = '_blank'
        link.rel = 'noopener'
        const text = node('p', '', t("HubSpot Free can hold follow-up tasks. Check that the integration credential has task API access in your account. "))
        text.append(link)
        guide.append(text)
      }
      if (missing.has('odoo')) {
        const link = node('a', '', 'Odoo external API')
        link.href = 'https://www.odoo.com/documentation/19.0/developer/reference/external_api.html'
        link.target = '_blank'
        link.rel = 'noopener'
        const text = node('p', '', t("Odoo is optional. Configure an Odoo 19 or later instance with external API access and a receipt model. "))
        text.append(link)
        guide.append(text)
      }
      const settings = node('p', '', 'Set ')
      settings.append(node('code', '', 'YARDLINE_BUSINESS_SYNC_FILE'), ' to a private server configuration file and ',
        node('code', '', 'YARDLINE_BUSINESS_SYNC_DB'), ' to a separate outbox database. Restart the private sync process, then refresh this page.')
      guide.append(settings)
    }
    const deliveries = find('deliveries')
    deliveries.replaceChildren()
    if (!state.sync.length) deliveries.append(node('p', 'activity-empty', t("No delivery events have been recorded.")))
    for (const event of state.sync) {
      const entry = node('div', 'activity-event')
      entry.append(node('strong', '', event.provider), chip(event.status, deliveryOutcomes, t),
        node('span', 'activity-cell', formatTime(event.at)))
      deliveries.append(entry)
      if(event.reconcilable) {
        const controls=node('div','activity-reconcile')
        const id=node('input')
        id.inputMode='numeric'
        id.placeholder=t("Existing HubSpot task ID")
        id.setAttribute('aria-label',id.placeholder)
        const check=node('button','activity-button',t("Verify task"))
        const info=node('p','',t("Check the existing task against this receipt. No new task will be created."))
        info.setAttribute('role','status')
        check.onclick=async()=>{
          if(!/^[1-9]\d{0,18}$/.test(id.value.trim())){
            info.textContent=t("Enter the numeric ID of an existing task.")
            return
          }
          check.disabled=true
          try{
            const result=await api('/reconcile',{sequence:event.id,taskId:id.value.trim()})
            if(disposed)return
            if(result.verified)await load()
            else info.textContent=t("No verified match. Check the task and receipt before taking further action.")
          }catch{info.textContent=t("HubSpot verification unavailable. No task was sent.")}
          finally{check.disabled=false}
        }
        controls.append(id,check,info)
        deliveries.append(controls)
      }
    }
  }

  function render() {
    for (const tab of tabs) tab.setAttribute('aria-pressed', String(view === tab.dataset.view))
    for (const panel of panels) panel.hidden = !loaded || view !== panel.dataset.panel
    filters.hidden = view === 'integrations' || !loaded
    visible = filteredCalls()
    if (view !== 'calls' || !visible.includes(selected)) showDetails(null)
    renderCalls()
    renderMetrics()
    renderIntegrations()
  }

  async function load() {
    if (pending) return
    pending = true
    refresh.disabled = true
    message.textContent = t("Loading activity…")
    root.setAttribute('aria-busy', 'true')
    try {
      const next = records(await api('/activity'))
      if (disposed) return
      state = next
      loaded = true
      for (const [select, heading, values] of [
        [agent, t("All assistants"), [...new Set(state.calls.map(call => call.agent))].sort().map(name => [name, name])],
        [channel, t("All channels"), [...new Set(state.calls.map(call => call.channel))].sort().map(name => [name, t(name)])],
        [outcome, t("All statuses"), Object.entries(callOutcomes).map(([code,label])=>[code,t(label)])]
      ]) options(select, heading, values)
      message.textContent = ''
      render()
    } catch {
      if (!disposed) message.textContent = t("Could not load activity. Try refreshing.")
    } finally {
      pending = false
      if (!disposed) {
        refresh.disabled = false
        root.removeAttribute('aria-busy')
      }
    }
  }

  refresh.onclick = load
  filters.onchange = () => {
    showDetails(null)
    render()
  }
  for (const tab of tabs) tab.onclick = () => {
    view = tab.dataset.view
    render()
  }
  find('export').onclick = () => {
    // Exclude internal references, assistant names and provider details.
    downloadJson(visible.map(({ status, turns, elapsedMs, startedAt, endedAt }) => ({
      status, turns, elapsedMs,
      startedAt: startedAt === null ? null : new Date(startedAt).toISOString(),
      endedAt: endedAt === null ? null : new Date(endedAt).toISOString()
    })))
  }
  render()
  await load()
  return () => { disposed = true }
}

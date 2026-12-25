// The consumer is deliberately pure. It never opens a connection, mutates
// an order, or authorizes a caller. A trusted host owns persistence and ACLs.
const type = 'com.yardline.delivery.rescheduled.v1'
const validId = value => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value)
const validVersion = n => Number.isSafeInteger(n) && n > 0

export function receiptEvent(tenant, receipt) {
  const {id, site, revision, oldHour, newHour, version, committedAt} = receipt
  const event = {
    specversion:'1.0', type, source:'urn:yardline:desk:' + tenant,
    id, time:committedAt, datacontenttype:'application/json',
    data:{site, revision, oldHour, newHour, version}
  }
  if (receipt.status !== 'committed' || !valid(event)) throw Error('Invalid delivery event')
  return event
}

function valid(event) {
  const d = event?.data
  return event?.specversion === '1.0' && event.type === type && event.datacontenttype === 'application/json' &&
    typeof event.source === 'string' && /^urn:yardline:desk:[a-zA-Z0-9_-]{1,64}$/.test(event.source) &&
    typeof event.time === 'string' && Number.isFinite(Date.parse(event.time)) && validId(event.id) &&
    ['West','East'].includes(d?.site) && validVersion(d.revision) && validVersion(d.version) && d.version >= 2 &&
    Number.isInteger(d.oldHour) && d.oldHour >= 0 && d.oldHour < 24 &&
    [12,13,14].includes(d.newHour) && d.oldHour !== d.newHour
}

export function reduceDispatch(order, event) {
  if (!valid(event) || !validVersion(order?.version) || order.source !== event.source ||
      order.site !== event.data.site) return {status:'rejected',order}
  const {oldHour, newHour, version, revision} = event.data
  if (order.lastId === event.id) {
    const same = order.version === version && order.hour === newHour &&
      order.lastRevision === revision && order.lastHour === oldHour && order.lastTime === event.time
    return {status:same ? 'duplicate' : 'conflict',order}
  }
  if (order.version + 1 !== version || order.hour !== oldHour ||
      (order.lastRevision !== undefined && (!validVersion(order.lastRevision) || order.lastRevision >= revision))) {
    return {status:'conflict',order}
  }
  return {status:'applied',order:{...order,hour:newHour,version,lastRevision:revision,
    lastId:event.id,lastHour:oldHour,lastTime:event.time}}
}

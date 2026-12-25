import { reduceDispatch } from '../../src/dispatch-events.mjs'

const get = id => document.getElementById(id)
const event = JSON.parse(get('event').textContent)
const status = {applied:'Applied once',duplicate:'Duplicate ignored',conflict:'Version conflict',rejected:'Rejected'}
let order
function show() {
  get('destination').textContent = order.site + ' · ' + (order.hour%12 || 12) + (order.hour<12?' AM':' PM') + ' · v' + order.version
}
function reset(){
  const newer = get('conflict').checked
  order = {source:event.source,site:event.data.site,hour:newer?14:event.data.oldHour,version:event.data.version+(newer?1:-1)}
  get('sync').textContent = 'Waiting for the first event.'
  get('deliveries').replaceChildren()
  get('send').textContent = 'Send sample event'
  show()
}
get('send').onclick = () => {
  const outcome = reduceDispatch(order,event)
  order = outcome.order
  get('sync').textContent = status[outcome.status]
  const item = document.createElement('li')
  item.textContent = status[outcome.status] + ' · Reference #' + event.data.revision
  const list = get('deliveries')
  list.prepend(item)
  if(list.children.length>4) list.lastElementChild.remove()
  get('send').textContent = 'Send again'
  show()
}
get('conflict').onchange = reset
get('reset').onclick = () => {get('conflict').checked=false;reset()}
reset()

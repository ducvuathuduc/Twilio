import {test} from 'node:test'
import assert from 'node:assert/strict'
import {suggestReason} from '../harness/handset/service-reason.mjs'

test('service suggestions are closed categories and ambiguous requests remain unclassified',()=>{
  for(const [text,expected] of [
    ['Mạng nhà tự nhiên rớt, nhờ bên mình hỗ trợ','technical-support'],
    ['Can I reschedule a visit?','appointment'],
    ['No me llegó el paquete','order-status'],
    ['Tôi muốn trả hàng','returns'],
    ['Quiero presentar una queja','complaint'],
    ['Có vấn đề với hóa đơn','billing'],
    ['My delivery and refund are both late','other'],
    ['Tôi muốn đổi lịch và khiếu nại','other'],
    ['unknown','other'],[undefined,'other']
  ])assert.equal(suggestReason(text),expected)
})

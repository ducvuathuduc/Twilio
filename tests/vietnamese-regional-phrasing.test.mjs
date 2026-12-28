import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog } from '../harness/manage/catalog.mjs'
import { customerCareGuidance } from '../src/customer-care.mjs'
import { createLookup } from '../src/knowledge.mjs'
import { KnowledgeSession } from '../src/knowledge-session.mjs'

const examples = [
  ['retail', 'Dạ, cho tớ hỏi tôi có bao lâu để trả hàng ạ?', 'Tôi có bao lâu để trả hàng?'],
  ['logistics', 'Coi đơn hàng đang ở mô rứa?', 'Coi đơn hàng đang ở đâu vậy?'],
  ['hotel', 'Tôi có thể nhận phòng núc mấy giờ ạ?', 'Tôi có thể nhận phòng lúc mấy giờ?'],
  ['bike', 'Cửa hàng có sửa xe đạp điện hổng?', 'Cửa hàng có sửa xe đạp điện không?'],
  ['automotive', 'Nàm sao biết khi nào xe sửa xong?', 'Làm sao biết khi nào xe sửa xong?'],
  ['telecom', 'Làm răng kiểm tra khu vực tôi có mất mạng không?', 'Làm sao kiểm tra khu vực tôi có mất mạng không?'],
  ['education', 'Tôi xin giấy xác nhận sinh viên thế răng?', 'Tôi xin giấy xác nhận sinh viên thế nào?'],
  ['home-services', 'Thợ sắp tới có báo trước hông?', 'Thợ sắp tới có báo trước không?'],
  ['restaurant', 'Dạ, dời giờ đặt bàn ăn tối được hông?', 'Dời giờ đặt bàn ăn tối được không?'],
  ['electronics-repair', 'Cho em hỏi tôi xem tiến độ sửa thiết bị ở mô?', 'Tôi xem tiến độ sửa thiết bị ở đâu?'],
  ['hvac', 'Tôi xem khung giờ thợ điện lạnh đến ở mô rứa?', 'Tôi xem khung giờ thợ điện lạnh đến ở đâu?']
]

function profileFor(industry) {
  return {
    ...catalog.find(row => row.industry === industry && row.language === 'vi'),
    greeting: 'Chào bạn.',
    fallback: 'Mình chưa nghe rõ câu hỏi. Bạn nói lại giúp mình nhé.'
  }
}

for (const [industry, utterance, question] of examples) {
  test('Vietnamese regional wording selects an approved answer in ' + industry, async () => {
    let providerCalls = 0
    const assistant = profileFor(industry)
    const lookup = createLookup({fastPhrasing:true,apiKey:'fixture',request:() => {providerCalls++}})
    const session = new KnowledgeSession({assistant,pin:'123456',locale:'vi-VN',customerCare:'browser',lookup})
    const ask = voicePrompt => session.receive({type:'prompt',last:true,voicePrompt})
    const expected = assistant.entries.find(entry => entry.question === question)
    try {
      assert.ok(expected)
      assert.notEqual(await ask(utterance),expected.answer)
      for (const digit of '123456') await session.receive({type:'dtmf',digit})
      assert.equal(await ask(utterance),expected.answer)
      assert.equal(providerCalls,0)
    } finally {
      session.close()
    }
  })
}

test('regional equivalents preserve quantities, conditions, objects and conflicting policies', async () => {
  const lookup = createLookup({fastPhrasing:true})
  for (const [industry, utterance] of [
    ['hotel','Tôi có thể nhận phòng núc mấy giờ ở Nam Định?'],
    ['hotel','Tôi có thể nhận phòng núc mấy giờ nếu đổi giá?'],
    ['retail','Dạ, tôi sẽ nhận 200 nghìn tiền hoàn bằng cách nào?'],
    ['restaurant','Dời giờ đặt bàn ăn trưa được hông?'],
    ['bike','Cửa hàng hổng sửa xe đạp điện đúng hông?']
  ]) {
    const assistant = profileFor(industry)
    assert.equal((await lookup(assistant,utterance)).matched,false,utterance)
  }

  const assistant = profileFor('hotel')
  assistant.entries = [...assistant.entries, {question:'Tôi có thể nhận phòng núc mấy giờ?',answer:'Bạn hỏi lễ tân.'}]
  const actual = await lookup(assistant,'Tôi có thể nhận phòng núc mấy giờ ạ?')
  assert.equal(actual.matched,false)
})

test('Vietnamese human support recognizes bounded L/N and Southern wording', () => {
  const guidance = text => customerCareGuidance(text,'vi-VN','phone')?.intent
  assert.equal(guidance('Dạ, cho tui lói chuyện với nhân viên được hông?'),'human')
  assert.equal(guidance('Cho tui gặp nhân viên được hổng?'),'human')
  assert.equal(guidance('Cho tui lói chuyện với nhân viên nếu đổi được lịch.'),undefined)
  assert.equal(guidance('Cho tui gặp Lan được hông?'),undefined)
  assert.equal(guidance('Cho tôi biết số dư của tôi được hông?'),'private-account')
})

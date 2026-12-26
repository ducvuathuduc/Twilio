import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalog } from '../harness/manage/catalog.mjs'
import { configuration } from '../src/assistant-profile.mjs'
import { createLookup } from '../src/knowledge.mjs'

const fallback = 'Please ask the service desk.'
const findTemplate = (industry, language) => catalog.find(item =>
  item.industry === industry && item.language === language)

test('the sample FAQ templates for eleven industries import and answer every saved question locally', async () => {
  assert.deepEqual(catalog.map(({ industry, language }) => `${industry}/${language}`).sort(),
    ['automotive', 'bike', 'education', 'electronics-repair', 'home-services', 'hotel', 'hvac', 'logistics', 'restaurant', 'retail', 'telecom'].flatMap(industry =>
      ['en', 'es', 'vi'].map(language => `${industry}/${language}`)))
  let requests = 0
  const lookup = createLookup({ apiKey: 'fixture', request: () => { requests++ } })

  for (const { industry, language, entries } of catalog) {
    assert.ok(entries.length >= 3)
    const profile = configuration({
      name: `Sample ${industry}`, voice: 'Savannah', greeting: 'How can I help?', fallback, entries
    })
    const samplePolicy = { en: /sample/, es: /de ejemplo/, vi: /mẫu/ }[language]
    for (const entry of entries) {
      assert.match(entry.answer, samplePolicy)
      assert.deepEqual(await lookup(profile, entry.question), { ...entry, matched: true })
    }
  }
  assert.equal(requests, 0)
})

test('specialty FAQ keeps unapproved commitments and technical instructions out of replies', async () => {
  const lookup = createLookup({fastPhrasing:true})
  for (const [industry, language, question] of [
    ['restaurant', 'en', 'Can you guarantee my dish is safe with a severe allergy?'],
    ['restaurant', 'vi', 'Đổi giờ bàn cho tôi ngay và miễn phí hủy được không?'],
    ['electronics-repair', 'vi', 'Bạn xác nhận máy của tôi đã sửa xong chưa?'],
    ['electronics-repair', 'es', '¿Pueden garantizar gratis la reparación de mi equipo?'],
    ['hvac', 'en', 'How do I rewire my air conditioner?'],
    ['hvac', 'es', '¿Me puedes confirmar una visita para hoy sin hablar con un técnico?']
  ]) {
    const profile = { ...findTemplate(industry, language), fallback }
    assert.deepEqual(await lookup(profile, question), {answer:fallback, matched:false, question:null})
  }
})

test('saved regional vocabulary yields the same answer as the corresponding canonical FAQ', async () => {
  const lookup = createLookup()
  for (const [industry, language, canonical, alternate] of [
    ['logistics', 'en', 'How do I track my package?', 'How can I track my parcel?'],
    ['hotel', 'vi', 'Khách sạn có bãi đỗ xe không?', 'Khách sạn có chỗ đậu xe hông?'],
    ['hotel', 'es', '¿El hotel tiene estacionamiento?', '¿El hotel tiene aparcamiento?'],
    ['bike', 'vi', 'Bên mình có vá săm xe đạp không?', 'Tiệm có vá ruột xe đạp hông?'],
    ['bike', 'es', '¿Reparan pinchazos?', '¿Arreglan llantas ponchadas?'],
    ['automotive', 'vi', 'Tôi đổi lịch bảo dưỡng ô tô thế nào?', 'Dời lịch thay nhớt được không?'],
    ['telecom', 'en', 'How do I check for an internet outage?', 'Where can I see if broadband is down in my area?'],
    ['education', 'vi', 'Khi nào tôi đăng ký khóa học được?', 'Coi lịch ghi danh ở đâu vậy?'],
    ['home-services', 'es', '¿Cómo cambio la visita del técnico?', '¿Puedo reprogramar la reparación en casa?']
  ]) {
    const profile = { ...findTemplate(industry, language), fallback }
    const original = await lookup(profile, canonical)
    const variant = await lookup(profile, alternate)
    assert.equal(variant.matched, true, alternate)
    assert.equal(variant.answer, original.answer, alternate)
  }
})

test('the multilingual FAQ recovers captured recognition variants without model inference', async () => {
  let requests = 0
  const lookup = createLookup({fastPhrasing:true,apiKey:'fixture',request:()=>{requests++}})
  const samples = [
    ['retail', 'vi', 'tớ có bao lâu để trả hàng?'],
    ['logistics', 'vi', 'tôi cha cứu kiện hàng bằng cách nào?'],
    ['logistics', 'vi', 'ơi cha cứu kiện hàng bằng cách nào?'],
    ['retail', 'es', 'Cu ánto tiempo tengo para devolver un artículo?']
  ]
  for (const [industry, language, transcript] of samples) {
    const profile = {...findTemplate(industry,language),fallback}
    const answer = await lookup(profile,transcript)
    assert.equal(answer.matched,true,transcript)
    assert.equal(answer.answer,profile.entries[0].answer,transcript)
  }
  assert.equal(requests,0)
})

test('recognition repair preserves later conditions and does not answer outside its approved profile', async () => {
  let requests = 0
  const lookup = createLookup({fastPhrasing:true,apiKey:'fixture',request:()=>{requests++}})
  const samples = [
    ['retail', 'vi', 'tớ có bao lâu để trả hàng đã sử dụng?'],
    ['retail', 'vi', 'tớ có bao lâu để trả hàng ở cửa hàng Minh Long?'],
    ['logistics', 'vi', 'tôi cha cứu kiện hàng quốc tế bằng cách nào?'],
    ['logistics', 'vi', 'tôi cha cứu 2 kiện hàng bằng cách nào?'],
    ['logistics', 'vi', 'tôi cha cứu kiện hàng bằng cách nào, nếu đã hết hạn?'],
    ['logistics', 'vi', 'tôi. cha cứu kiện hàng bằng cách nào?'],
    ['logistics', 'vi', 'cha cứu kiện hàng của Walla Walla?'],
    ['retail', 'es', 'Cu ánto tiempo tengo para devolver un artículo usado?'],
    ['retail', 'es', 'Cu ánto tiempo tengo para devolver un artículo en la tienda Rosa?'],
    ['retail', 'es', 'Cu ánto tiempo tengo para devolver un artículo sin recibo?'],
    ['hotel', 'es', 'Cu ánto tiempo tengo para devolver un artículo?']
  ]
  for (const [industry, language, transcript] of samples) {
    const profile = {...findTemplate(industry,language),fallback}
    assert.equal((await lookup(profile,transcript)).matched,false,transcript)
  }
  const logistics = findTemplate('logistics','vi')
  const [canonical] = logistics.entries
  const conflict = {fallback,entries:[...logistics.entries,{...canonical,answer:'Conflicting answer'}]}
  assert.equal((await lookup(conflict,'tôi cha cứu kiện hàng bằng cách nào?')).matched,false)
  assert.equal(requests,0)
})

test('repeated words can select a saved answer through the bounded matcher with a mocked provider', async () => {
  for (const [industry, language, stuttered, canonical] of [
    ['bike', 'en', 'Do you fix fix flat tires?', 'Do you fix flat tires?'],
    ['hotel', 'vi', 'Bữa sáng sáng phục vụ lúc mấy giờ?', 'Bữa sáng phục vụ lúc mấy giờ?'],
    ['hotel', 'es', '¿A qué hora hora sirven el desayuno?', '¿A qué hora sirven el desayuno?']
  ]) {
    const profile = { ...findTemplate(industry, language), fallback }
    let requests = 0
    const lookup = createLookup({ apiKey: 'fixture', request: async (_url, init) => {
      requests++
      const { knownWords, questions } = JSON.parse(JSON.parse(init.body).input)
      assert.ok(knownWords.length > new Set(knownWords).size)
      return { ok: true, json: async () => ({
        status: 'completed',
        output: [{
          type: 'message', role: 'assistant', status: 'completed',
          content: [{ type: 'output_text', text: JSON.stringify({ index: questions.indexOf(canonical) }) }]
        }]
      }) }
    } })
    const entry = profile.entries.find(item => item.question === canonical)
    assert.deepEqual(await lookup(profile, stuttered), { ...entry, matched: true })
    assert.equal(requests, 1)
  }
})

test('spoken restarts preserve a complete question and never discard corrections or a second policy',async()=>{
  const lookup=createLookup({fastPhrasing:true})
  for(const [language,industry,text] of [
    ['en','bike','Do you, do you fix flat tires?'],
    ['vi','retail','Tôi có, tôi có bao lâu để trả hàng?'],
    ['es','logistics','¿C ómo rastreo mi paquete?']
  ]){
    const profile={...findTemplate(industry,language),fallback}
    assert.equal((await lookup(profile,text)).matched,true,text)
  }
  for(const text of ['Do you, do you not fix flat tires?', 'Do you sell bikes, do you fix flat tires?',
    'Do you, do you fix flat tires and brakes?']){
    assert.equal((await lookup({...findTemplate('bike','en'),fallback},text)).matched,false,text)
  }
})

test('Vietnamese regional meal questions preserve conditions and reject collisions',async()=>{
  const lookup=createLookup({fastPhrasing:true})
  const profile={fallback:'ask',entries:[
    {question:'Bữa trưa phục vụ lúc mấy giờ?',answer:'noon'},
    {question:'Bữa tối phục vụ lúc mấy giờ?',answer:'six'}]}
  for(const text of ['Cho tui hỏi, b-bữa trưa mấy giờ rứa?', 'Bữa trưa lúc mấy giờ vậy?', 'Cho em hỏi bữa trưa mấy giờ ạ?']){
    assert.equal((await lookup(profile,text)).answer,'noon',text)
  }
  for(const text of ['Bữa trưa mai mấy giờ rứa?', 'Bữa trưa và tối mấy giờ?', 'Bữa trưa cho đoàn mấy giờ?', 'Không phục vụ bữa trưa mấy giờ?']){
    assert.equal((await lookup(profile,text)).matched,false,text)
  }
  profile.entries.push({question:'Bữa trưa lúc mấy giờ?',answer:'one'})
  assert.equal((await lookup(profile,'Bữa trưa mấy giờ rứa?')).matched,false)
})

test('closed recognition variants preserve the action, object and policy scope', async () => {
  const lookup=createLookup({fastPhrasing:true})
  const rows=[
    ['retail','vi','Rồi có bao lâu để trả hàng?','Rồi có bao lâu để trả hàng đã mở?'],
    ['retail','vi','Ừ, có bao lâu để trả hàng?','Ừ, có bao lâu để trả hàng đã dùng?'],
    ['retail','vi','Tới có bao lâu để trả hàng?','Tới có bao lâu để trả hàng bên cửa hàng khác?'],
    ['education','es','¿Cu ándo me puedo inscribir al curso?','Cu ándo me puedo inscribir al curso sin pagar?'],
    ['education','vi','K hi nào tôi đăng ký khóa học được?','K hi nào tôi đăng ký khóa học được nếu thiếu hồ sơ?'],
    ['retail','es','Cuánt o tiempo tengo para devolver un artículo?','Cuánt o tiempo tengo para devolver un artículo sin recibo?'],
    ['home-services','es','¿Cómo cambia la visita del técnico?','Cómo cambia la visita del técnico el martes?'],
    ['bike','vi','C ửa hàng mở cửa khi nào?','C ửa hàng mở cửa khi nào vào ngày lễ?'],
    ['automotive','en','How do I res chedule my car service?','How do I res chedule my car service without a confirmation?'],
    ['automotive','vi','Ta đổi lịch bảo dưỡng ô tô thế nào?','Ta đổi lịch bảo dưỡng ô tô của khách khác thế nào?'],
    ['home-services','vi','Đối lịch thợ tới nhà bằng cách nào?','Đối lịch thợ tới nhà mà không có mã bằng cách nào?'],
    ['home-services','vi','Đổi lịch th ợ tới nhà bằng cách nào?','Đổi lịch th ợ tới nhà ngày mai bằng cách nào?'],
    ['telecom','vi','Làm sa o kiểm tra khu vực tôi có mất mạng không','Làm sa o kiểm tra khu vực nhà bạn tôi có mất mạng không']
  ]
  for (const [industry,language,recognized,modified] of rows){
    const template=findTemplate(industry,language)
    const profile={...template,fallback}
    assert.equal((await lookup(profile,recognized)).answer,template.entries[0].answer,recognized)
    assert.equal((await lookup(profile,modified)).matched,false,modified)
  }
  const ambiguous=findTemplate('retail','vi')
  assert.equal((await lookup({...ambiguous,fallback},'Tôi có bao lâu để trả hết?')).matched,false)
  const profile=findTemplate('home-services','es')
  assert.equal((await lookup({...profile,fallback},'Cómo cambió la visita del técnico?')).matched,false)
  const conflicted={...profile,fallback,entries:[...profile.entries,{
    question:'Cómo cambia la visita del técnico?',answer:'A conflicting saved policy.'
  }]}
  assert.equal((await lookup(conflicted,'C ómo cambia la visita del técnico?')).matched,false)
  const duplicated={...profile,fallback,entries:[...profile.entries,{
    question:'Cómo cambio la visita del técnico?',answer:'A conflicting saved policy.'
  }]}
  assert.equal((await lookup(duplicated,'Cómo cambia la visita del técnico?')).matched,false)
})

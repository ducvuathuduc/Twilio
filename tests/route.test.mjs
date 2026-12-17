import { test } from 'node:test'
import assert from 'node:assert/strict'
import { route } from '../src/route.mjs'

test('additional services, volume, addresses and mix cannot be collapsed into a schedule change',()=>{
  for(const words of ['Make East 1 pm and send two more trucks.','Pase West al mediodía y cambie la mezcla.',
    'Move East to one pm and change the address','Move West to noon plus another load',
    'Dời West sang một giờ chiều và đổi mác bê tông','Chuyển East sang trưa và đổi địa chỉ',
    'Change East to 12 and book a pump','Move West to 1 pm, and change the price']) {
    assert.equal(route(words).type,'clarify',words)
  }
})

test('spoken numbers and repairs can use conversational variants in three locales',()=>{
  for(const [text,site,hour] of [
    ['Get our West placement shifted to 1 this afternoon','West',13],
    ['Ponga East a las catorce horas','East',14],
    ['Póngalo en West a la una de la tarde','West',13],
    ['Dời West sang trưa, sửa lại East lúc trưa, không, East hai giờ chiều nha.','East',14],
    ['Book the West delivery for đúng mười hai giờ trưa','West',12],
    ['Dời East tới một giờ chiều. Khoan, để East như cũ và dời West vào trưa.','West',12],
    ['I need the East truck at fourteen hundred','East',14],
    ['No, the other job instead','East',12],
  ]) assert.deepEqual(route(text,{active:{site:'West',hour:12}}),{type:'propose',site,hour},text)
  assert.equal(route('Did my last change go through?').type,'status')
  assert.equal(route('Nối máy cho điều phối viên').type,'escalate')
  assert.equal(route('Ajá, le escucho').type,'noop')
})

test('an opposite site requires a verified draft and never falls back to the existing site',()=>{
  const text='Đổi bên đối diện sang đúng hai giờ chiều giúp em.'
  assert.deepEqual(route(text,{active:{site:'West',hour:13}}),{type:'propose',site:'East',hour:14})
  assert.deepEqual(route(text),{type:'clarify'})
})

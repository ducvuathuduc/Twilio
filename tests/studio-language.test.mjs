import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { studioLocale, studioRoutesVi, studioTranslator } from '../harness/manage/studio-language.mjs'

test('Vietnamese Studio navigation covers the exact set of registered views', () => {
  const html=readFileSync(new URL('../harness/manage/index.html',import.meta.url),'utf8')
  const js=readFileSync(new URL('../harness/manage/app.mjs',import.meta.url),'utf8')
  const links=[...html.matchAll(/href="(#[a-z]+)"/gu)].map(([,route])=>route).sort()
  const views=[...js.matchAll(/^\s*\['(#[a-z]+)',\[/gmu)].map(([,route])=>route).sort()
  assert.equal(links.length,28)
  assert.deepEqual(links,views)
  assert.deepEqual(Object.keys(studioRoutesVi).sort(),views)
  assert.equal(new Set(Object.values(studioRoutesVi)).size,links.length)
})

test('Studio language remains separate from unrecognised labels and access roles', () => {
  assert.equal(studioLocale('vi'),'vi')
  for(const invalid of ['vi-VN','es','admin','__proto__',null]){
    assert.equal(studioLocale(invalid),'en')
  }
  assert.equal(studioTranslator('vi')('viewer'),'Người xem')
  assert.equal(studioTranslator('en')('viewer'),'viewer')
  assert.equal(studioTranslator('vi')('toString'),'toString')
  assert.equal(studioTranslator('vi')('Customer support'),'Customer support')
})

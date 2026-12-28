import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {localizedVoices,SONIC_MODEL} from '../../src/cartesia.mjs'
import {customerCareGuidance} from '../../src/customer-care.mjs'
import {catalog} from '../manage/catalog.mjs'

// Only public stock phrases qualify. Never cache dynamic caller or approval content.
const lines=new Set(catalog.filter(c=>c.language==='vi').flatMap(c=>c.entries.map(e=>e.answer)))
for(const text of ['Tôi muốn gửi khiếu nại','Tôi muốn góp ý','Cho mình gặp nhân viên','Cho tôi biết số dư tài khoản','Cái đó']){
  const message=customerCareGuidance(text,'vi-VN','browser')
  if(message)lines.add(message.text)
}
const english=new Set(catalog.filter(c=>c.language==='en').flatMap(c=>c.entries.flatMap(e=>[
  e.answer,'Is this the question you meant? '+e.question
])))
for(const text of ['I want to file a complaint','I want to leave feedback','Can I speak to a human?','Please show me my account balance']){
  const message=customerCareGuidance(text,'en-US','browser')
  if(message)english.add(message.text)
}
export const englishLines=Object.freeze([...english])
export const preparedLines=Object.freeze([...lines])
export const fileName=(text,language='vi')=>createHash('sha256').update(JSON.stringify([SONIC_MODEL,localizedVoices[language],text,1,...(language==='vi'?[]:[language])])).digest('hex')+'.ulaw'
export function withPreparedVoice(lab,read=name=>readFileSync('.samples/prepared-vi/'+name)){
  return {...lab,openVoice(){
    const channel=lab.openVoice()
    return {...channel,async synthesize(options){
      const {signal,text,voice,speed,language,onChunk}=options
      const approved=language==='vi'?lines:language==='en'?english:null
      if(!approved||voice!==localizedVoices[language]||speed!==1||!approved.has(text))return channel.synthesize(options)
      signal?.throwIfAborted()
      let audio
      try{audio=read(fileName(text,language))}catch{return channel.synthesize(options)}
      if(!Buffer.isBuffer(audio)||!audio.length||audio.length>240000)return channel.synthesize(options)
      for(let i=0;i<audio.length;i+=1600){
        signal?.throwIfAborted()
        onChunk(audio.subarray(i,i+1600))
      }
      return {audioSeconds:audio.length/8000,prepared:true}
    }}
  }}
}

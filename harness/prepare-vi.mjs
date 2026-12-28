import {mkdirSync,existsSync,writeFileSync} from 'node:fs'
import {createCartesiaLab,localizedVoices} from '../src/cartesia.mjs'
import {englishLines,preparedLines,fileName} from './handset/prepared-voice.mjs'
if(process.argv[2]==='--live'&&process.env.CARTESIA_API_KEY){
  const language=process.argv.includes('--english')?'en':'vi'
  const lines=language==='en'?englishLines:preparedLines
  const lab=createCartesiaLab({apiKey:process.env.CARTESIA_API_KEY,creditLimit:6000})
  const voice=lab.openVoice()
  mkdirSync('.samples/prepared-vi',{recursive:true,mode:0o700})
  try{
    for(const text of lines){
      const path='.samples/prepared-vi/'+fileName(text,language)
      if(existsSync(path))continue
      const {audio}=await voice.synthesize({text,voice:localizedVoices[language],language,speed:1})
      writeFileSync(path,audio,{flag:'wx',mode:0o600})
    }
    console.log(lines.length,lab.usage())
  }finally{voice.release()}
}else console.log('Not run. Paid Cartesia opt-in requires --live.')

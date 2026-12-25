const tabs=[...document.querySelectorAll('[data-business]')]
const guide=document.querySelector('.live-guide')
if(guide){
  const update=()=>{guide.hidden=Date.now()>=Date.parse(guide.dataset.until)}
  update()
  setInterval(update,30000)
}
const panels=[...document.querySelectorAll('.business-demo')]
const data=JSON.parse(document.getElementById('example-data').textContent)
for (const [index,tab] of tabs.entries()) {
  tab.onclick=()=>{
    for (const [n,panel] of panels.entries()) {
      panel.hidden=n!==index
      if (panel.hidden) panel.querySelector('audio').pause()
      tabs[n].setAttribute('aria-pressed',String(n===index))
    }
  }
  const panel=panels[index]
  const audio=panel.querySelector('audio')
  const answer=panel.querySelector('[role=status]')
  const questions=panel.querySelectorAll('[data-clip]')
  for (const button of questions) {
    button.onclick=async()=>{
      for (const item of questions) item.setAttribute('aria-pressed',String(item===button))
      answer.textContent=button.querySelector('template').content.textContent
      audio.hidden=false
      audio.src=button.dataset.clip
      try {await audio.play()} catch (error) {
        if(error.name!=='AbortError') answer.textContent+=' Audio unavailable.'
      }
    }
  }
  panel.querySelector('[data-download]').onclick=()=>{
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(data[index],null,2)],{type:'application/json'}))
    a.download='yardline-questions-'+(index+1)+'.json'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
}

function openSample(){
  const sample=document.getElementById(location.hash.slice(1))?.querySelector('.catalog-call')
  if(sample){sample.open=true; sample.scrollIntoView({block:'center'})}
}
addEventListener('hashchange',openSample)
openSample()
document.addEventListener('play',event=>{
  for(const audio of document.querySelectorAll('audio'))if(audio!==event.target)audio.pause()
},true)

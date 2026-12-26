const steps = [
  {id:'input', title:'Customer question', description:'Enter one sample question to evaluate this assistant.'},
  {id:'route', title:'Route request', description:'Yardline checks approved answers and detects requests that need service guidance.'},
  {id:'answer', title:'Approved answer', description:'Return the saved knowledge base answer when the question matches.'},
  {id:'guidance', title:'Service guidance', description:'Give the customer a safe next step when their request needs special handling.'},
  {id:'fallback', title:'Fallback', description:'Use the saved fallback when the request does not match approved content.'}
]

const guidanceLabels = new Map([
  ['complaint','Complaint'],['feedback','Feedback'],['human','Staff support'],
  ['private-account','Account privacy'],['clarify','Clarification']
])

export function workflowOutcome(result) {
  if (typeof result?.answer !== 'string' || !result.answer.trim() ||
      typeof result.matched !== 'boolean') throw Error('Invalid workflow response')
  if (result.matched) return {step:'answer',label:'Approved answer',answer:result.answer}
  if (guidanceLabels.has(result.intent)) {
    return {step:'guidance',label:guidanceLabels.get(result.intent),answer:result.answer}
  }
  return {step:'fallback',label:'Fallback',answer:result.answer}
}

export async function mountWorkflows(target,api,session) {
  const {items}=await api('/assistants')
  target.className='workflow'
  target.innerHTML=`
    <header class="wf-header"><h1>Workflows</h1><a href="#assistants">Manage assistants</a></header>
    <div class="wf-content">
      <section class="wf-map" aria-label="Assistant workflow">
        <div class="wf-assistant"><label>Assistant <select></select></label><p data-revision></p></div>
        <div class="wf-canvas"><div class="wf-sequence"></div><div class="wf-paths" aria-label="Possible outcomes"></div></div>
      </section>
      <section class="wf-detail" aria-label="Workflow preview">
        <div class="wf-inspector"><h2 data-title></h2><p data-description></p></div>
        <form><label>Sample question<textarea required maxlength="320" rows="3"></textarea></label>
          <button class="wf-example" type="button">Use a saved question</button>
          <button class="wf-run" type="submit">Run preview</button>
        </form>
        <p role="status"></p><section class="wf-answer" hidden><h3></h3><p></p></section>
      </section>
    </div>`
  const find=selector=>target.querySelector(selector)
  if(!items.length){
    const empty=document.createElement('p')
    empty.className='wf-empty'
    empty.textContent='Create an assistant to preview its workflow.'
    find('.wf-content').replaceWith(empty)
    return
  }
  const select=find('select'), question=find('textarea'), form=find('form')
  const verdict=find('.wf-answer'), notice=find('[role=status]')
  const run=find('.wf-run'), example=find('.wf-example')
  const readOnly=session.role==='viewer'
  const buttons=new Map()
  let generation=0
  let disposed=false
  for(const item of items) select.add(new Option(item.name,item.id))
  function inspect(id){
    const step=steps.find(item=>item.id===id)
    find('[data-title]').textContent=step.title
    find('[data-description]').textContent=step.description
    for(const [key,button] of buttons) button.setAttribute('aria-pressed',String(key===id))
  }
  for(const step of steps){
    const button=document.createElement('button')
    button.type='button'
    button.className='wf-node'
    button.textContent=step.title
    button.onclick=()=>inspect(step.id)
    find(step.id==='input'||step.id==='route'?'.wf-sequence':'.wf-paths').append(button)
    buttons.set(step.id,button)
  }
  const current=()=>items.find(item=>item.id===select.value)
  function choose(){
    generation++
    find('[data-revision]').textContent='Version '+current().revision
    question.value=''
    example.disabled=!current().entries?.length
    verdict.hidden=true
    run.disabled=false
    notice.textContent=readOnly?'Editors can run previews.':''
    inspect('input')
  }
  select.onchange=choose
  example.onclick=()=>{
    question.value=current().entries[0].question
    question.focus()
  }
  form.hidden=readOnly
  form.onsubmit=async event=>{
    event.preventDefault()
    const text=question.value.trim()
    if(readOnly||!text||text.length>320||run.disabled)return
    const view=++generation
    const payload={id:select.value,question:text}
    run.disabled=true
    verdict.hidden=true
    notice.textContent='Running preview…'
    inspect('route')
    try {
      const outcome=workflowOutcome(await api('/compose',payload))
      if(disposed||view!==generation)return
      verdict.querySelector('h3').textContent=outcome.label
      verdict.querySelector('p').textContent=outcome.answer
      verdict.hidden=false
      notice.textContent='Preview complete.'
      inspect(outcome.step)
    } catch {
      if(!disposed&&view===generation)notice.textContent='Could not run the preview. Try again.'
    } finally {
      if(!disposed&&view===generation)run.disabled=false
    }
  }
  choose()
  return ()=>{disposed=true}
}

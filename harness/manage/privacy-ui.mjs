export async function mountPrivacy(root,api,session){
  root.className='privacy-view'
  root.innerHTML=`
    <header><h1>Privacy</h1><button type="submit" form="privacy-form" disabled>Save changes</button></header>
    <form id="privacy-form">
      <h2>Workspace controls</h2>
      <p>Applies to private business assistants in this workspace. The public phone line is configured separately.</p>
      <div class="privacy-rule">Data handling</div>
      <details open>
        <summary>Answer matching</summary>
        <div>
          <label>Match questions locally <input type="checkbox" name="localMatching" role="switch"></label>
          <p>Skip the external language model for new FAQ lookups. Speech recognition and voice playback still use the configured speech providers.</p>
        </div>
      </details>
      <details open>
        <summary>Chat Logs</summary>
        <div>
          <label>Keep Composer activity <input type="checkbox" name="storeChatMetadata" role="switch"></label>
          <p>Keep up to 100 results in memory, with assistant name, version, time and outcome. Turning this off clears that history for everyone in this workspace.</p>
          <p>No message text is saved in Chat Logs. Open threads are cleared when you leave Composer.</p>
        </div>
      </details>
      <div class="privacy-rule">Other records</div>
      <details>
        <summary>Call and service history</summary>
        <div><p>Browser call counters and latency samples are separate. Service cases, booking records and access history remain stored after these preferences change.</p>
        <a href="#sessions">View sessions ↗</a> · <a href="#cases">Service cases ↗</a></div>
      </details>
      <p role="status"></p>
    </form>`
  const form=root.querySelector('form'),save=root.querySelector('button'),notice=root.querySelector('[role=status]')
  const editable=['admin','owner'].includes(session.role)
  const local=form.elements.localMatching,metadata=form.elements.storeChatMetadata
  let state=await api('/privacy'),pending=false
  function render(){
    local.checked=state.localMatching
    metadata.checked=state.storeChatMetadata
    local.disabled=metadata.disabled=!editable
    save.hidden=!editable
    save.disabled=true
  }
  render()
  if(!editable)notice.textContent='Only an owner or administrator can change these settings.'
  form.onchange=()=>{
    save.disabled=pending||!editable||(state.localMatching===local.checked&&state.storeChatMetadata===metadata.checked)
  }
  form.onsubmit=async event=>{
    event.preventDefault()
    if(!editable||pending||save.disabled)return
    if(state.storeChatMetadata&&!metadata.checked&&!confirm('Clear Composer activity for this workspace and stop logging new results?'))return
    pending=true
    save.disabled=local.disabled=metadata.disabled=true
    try{
      state=await api('/privacy',{revision:state.revision,localMatching:local.checked,storeChatMetadata:metadata.checked})
      notice.textContent='Workspace settings saved.'
      render()
    }catch{
      notice.textContent='Could not confirm this revision. Reopen Privacy to check the current settings.'
    }finally{pending=false}
  }
}

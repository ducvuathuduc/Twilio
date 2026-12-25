const find = document.querySelector('.search input')
const groups = [...document.querySelectorAll('.desktop-nav section')]
function filter() {
  const query = find.value.trim().toLowerCase()
  for (const group of groups) {
    const links = [...group.querySelectorAll('a')]
    for (const link of links) link.hidden = !link.textContent.toLowerCase().includes(query)
    group.hidden = links.every(link => link.hidden)
  }
  document.querySelector('.no-links').hidden = groups.some(group=>!group.hidden)
}
find.oninput = filter
find.onkeydown = e => {
  if (e.key === 'Enter') document.querySelector('.desktop-nav a:not([hidden])')?.click()
  if (e.key === 'Escape') { find.value = ''; filter(); find.blur() }
}
document.addEventListener('keydown',e=>{
  if ((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='k' && find.offsetWidth) {
    e.preventDefault()
    find.focus()
  }
})

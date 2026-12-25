const articles = [...document.querySelectorAll('[data-topic]')]
const byId = new Map(articles.map(article => [article.id, article]))
const sidebarLinks = [...document.querySelectorAll('[data-topic-link]')]
const tabs = [...document.querySelectorAll('[data-tab]')]
const toc = document.querySelector('.contents ul')
const tocPanel = document.querySelector('.contents')
const menu = document.querySelector('.sidebar-toggle')
const dialog = document.querySelector('.search-dialog')
const searchButton = document.querySelector('.search-trigger')
const input = document.getElementById('docs-search')
const results = document.querySelector('.search-results')
const searchStatus = document.getElementById('search-status')
let rendered
let selectedResult = 0
let frame = 0

function markCurrent(link, current, type = 'page') {
  if (current) link.setAttribute('aria-current', type)
  else link.removeAttribute('aria-current')
}

function closeMenu() {
  menu.setAttribute('aria-expanded', 'false')
  document.body.classList.remove('sidebar-open')
}

function updateContents() {
  frame = 0
  const headings = [...rendered.querySelectorAll('h2[id]')]
  const threshold = document.querySelector('.navrow').getBoundingClientRect().bottom + 78
  const current = headings.findLast(heading => heading.getBoundingClientRect().top <= threshold) ?? headings[0]
  for (const link of toc.querySelectorAll('a')) markCurrent(link, link.hash === '#' + current?.id, 'location')
}

function render(move = false) {
  const url = new URL(location.href)
  const target = document.getElementById(url.hash.slice(1))
  const targetArticle = target?.closest('[data-topic]')
  const topic = targetArticle ?? byId.get(url.searchParams.get('topic')) ?? articles[0]
  const changed = topic !== rendered
  if (changed) {
    rendered = topic
    for (const article of articles) article.hidden = article !== topic
    for (const link of sidebarLinks) markCurrent(link, link.dataset.topicLink === topic.id)
    for (const tab of tabs) markCurrent(tab, tab.dataset.tab === topic.querySelector('.eyebrow').textContent)
    const headings = [...topic.querySelectorAll('h2[id]')]
    toc.replaceChildren(...headings.map(heading => {
      const row = document.createElement('li')
      const link = document.createElement('a')
      link.textContent = heading.firstChild.textContent
      link.href = '#' + heading.id
      row.append(link)
      return row
    }))
    tocPanel.hidden = headings.length === 0
    document.title = 'Yardline Docs · ' + topic.querySelector('h1').textContent
  }
  closeMenu()
  if (move) {
    const focus = target && target !== topic ? target : topic.querySelector('h1')
    if (focus instanceof HTMLElement) {
      if (!focus.hasAttribute('tabindex')) focus.tabIndex = -1
      focus.focus({ preventScroll:true })
    }
    if (target && target !== topic) target.scrollIntoView({ block:'start' })
    else window.scrollTo(0, 0)
  }
  if (frame) cancelAnimationFrame(frame)
  frame = requestAnimationFrame(updateContents)
}

function follow(href) {
  const url = new URL(href, location.href)
  if (url.href !== location.href) history.pushState(null, '', url)
  render(true)
}

menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') === 'false'
  menu.setAttribute('aria-expanded', String(open))
  document.body.classList.toggle('sidebar-open', open)
})

document.addEventListener('click', event => {
  if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const link = event.target.closest('a[href]')
  if (!link || link.origin !== location.origin || link.pathname !== '/docs') return
  if (link.hash === '#doc-content') return
  event.preventDefault()
  if (dialog.open) dialog.close()
  follow(link.href)
})

window.addEventListener('popstate', () => render(true))
window.addEventListener('hashchange', () => render(true))
window.addEventListener('scroll', () => {
  if (!frame) frame = requestAnimationFrame(updateContents)
}, { passive:true })

const index = articles.flatMap(article => {
  const title = article.querySelector('h1').textContent
  const page = { title, group:article.querySelector('.eyebrow').textContent,
    summary:article.querySelector('.article-header p').textContent, url:`/docs?topic=${article.id}#${article.id}` }
  return [page, ...[...article.querySelectorAll('section')].map(section => {
    const heading = section.querySelector('h2')
    return { title:heading.firstChild.textContent, group:title, summary:section.textContent,
      url:`/docs?topic=${article.id}#${heading.id}` }
  })]
})

function selectResult(next) {
  const links = [...results.querySelectorAll('a')]
  if (!links.length) return
  selectedResult = (next + links.length) % links.length
  links.forEach((link, index) => markCurrent(link, index === selectedResult, 'true'))
  links[selectedResult].scrollIntoView({ block:'nearest' })
}

function search() {
  const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches = terms.length ? index.map(record => {
    const title = record.title.toLowerCase()
    const group = record.group.toLowerCase()
    const summary = record.summary.toLowerCase()
    const score = terms.map(term => title.includes(term) ? 8 : group.includes(term) ? 3 : summary.includes(term) ? 1 : 0)
    return { ...record, score:score.every(Boolean) ? score.reduce((total, value) => total + value, 0) : 0 }
  }).filter(record => record.score).sort((a, b) => b.score - a.score).slice(0, 12) : index.filter(record => byId.has(record.url.split('#')[1]))
  selectedResult = 0
  results.replaceChildren(...matches.map((record, resultIndex) => {
    const row = document.createElement('li')
    const link = document.createElement('a')
    const group = document.createElement('small')
    const title = document.createElement('strong')
    link.href = record.url
    group.textContent = record.group
    title.textContent = record.title
    markCurrent(link, resultIndex === 0, 'true')
    link.append(group, title)
    row.append(link)
    return row
  }))
  if (!matches.length) {
    const empty = document.createElement('li')
    empty.className = 'search-empty'
    empty.textContent = 'No matches. Try a site, provider or feature name.'
    results.append(empty)
  }
  searchStatus.textContent = matches.length ? `${matches.length} results` : 'No results'
}

function openSearch() {
  input.value = ''
  search()
  dialog.showModal()
  input.focus()
}

searchButton.addEventListener('click', openSearch)
input.addEventListener('input', search)
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close()
})
input.addEventListener('keydown', event => {
  const links = results.querySelectorAll('a')
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    selectResult(selectedResult + (event.key === 'ArrowDown' ? 1 : -1))
  } else if (event.key === 'Enter') {
    event.preventDefault()
    if (links[selectedResult]) {
      dialog.close()
      follow(links[selectedResult].href)
    }
  }
})
document.addEventListener('keydown', event => {
  if (dialog.open) return
  if (event.key === 'Escape' && document.body.classList.contains('sidebar-open')) {
    closeMenu()
    menu.focus()
  }
  if (event.target.closest('input,textarea,[contenteditable]')) return
  if (event.key === '/' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k')) {
    event.preventDefault()
    openSearch()
  }
})

for (const button of document.querySelectorAll('[data-copy]')) {
  let timeout
  button.addEventListener('click', async () => {
    clearTimeout(timeout)
    const code = button.closest('.snippet').querySelector('code')
    const status = document.getElementById('copy-status')
    try {
      await navigator.clipboard.writeText(code.textContent)
      button.textContent = 'Copied'
      status.textContent = 'Code copied to the clipboard.'
    } catch {
      const range = document.createRange()
      range.selectNodeContents(code)
      const selection = getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      button.textContent = 'Selected'
      status.textContent = 'Code selected. Use your system copy shortcut.'
    }
    timeout = setTimeout(() => {
      button.textContent = 'Copy'
      status.textContent = ''
    }, 1800)
  })
}

history.scrollRestoration = 'manual'
render(Boolean(location.hash))

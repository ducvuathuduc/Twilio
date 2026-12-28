const groups = [
  ['Build', [['assistants','Assistants','M16 7a4 4 0 11-8 0 4 4 0 018 0zM4 21v-2a8 5 0 0116 0v2'],
    ['squads','Squads','M3 5h6v6H3zM15 2h6v6h-6zM15 16h6v6h-6zM9 8h3v11h3M12 8V5h3'],
    ['businesses','Examples','M4 4h16v16H4zM4 9h16M10 9v11'],
    ['handset','Handset','M4 12a8 8 0 0116 0v6h-4v-7h4M4 11h4v7H4zm16 6q0 5-8 4'],
    ['integrations','Tools','M6 12h12M12 6v12M3 3h18v18H3z'],
    ['voices','Voice Library','M3 9v6m4-10v14m5-17v20m5-17v14m4-10v6'],
    ['workflows','Workflows','M3 3h7v7H3zM14 14h7v7h-7zM10 6h8v8'],
    ['docs','Developer docs','M9 5l-7 7 7 7m6-14 7 7-7 7']]],
  ['Test', [['studio','Test suites','M6 4l13 8-13 8z'],['evaluations','Evaluations','M4 12l6 6L20 5'],['replay','Replay','M3 5v6h6m-6 0a9 9 0 119 10M12 7v6l4 2']]],
  ['Observe', [['issues','Issues','M12 2 1 21h22zM12 9v5m0 2v2'],['boards','Boards','M3 3h18v18H3zM3 10h18M11 10v11'],['monitors','Monitors','M10 13V5a2 2 0 014 0v8a5 5 0 11-4 0z'],['chat-logs','Chat logs','M3 4h18v13H8l-5 4zM7 8h10M7 12h7'],['sessions','Session logs','M19 19l-5-5m2-5a7 7 0 11-14 0 7 7 0 0114 0z'],['chat','Chat','M3 4h18v13H8l-5 4zM7 8h10M7 12h7'],['outputs','Structured outputs','M4 3h11l5 5v13H4zM8 11h8M8 15h6'],['metrics','Metrics','M4 20v-5m6 5V4m6 16v-9m5 9V6'],['desk','Dispatch desk','M3 4h18v16H3zM3 10h18M10 4v16'],['logs','Call logs','M5 3h4l2 5-3 2 6 6 2-3 5 2v4q0 3-5 2Q3 17 3 6q0-3 2-3z'],
    ['calls','Transcript','M3 4h18v15H3zM6 8h12M6 12h8'],
    ['ledger','Receipts','M5 3h14v18l-4-2-3 2-3-2-4 2zm4 6h6m-6 4h5']]]
]

export function workspace(html,route) {
  const links = groups.map(([category,items]) => '<section><small>'+category+'</small>'+items.map(([slug,name,d]) =>
    '<a href="/'+slug+'"'+(route===slug?' aria-current="page"':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'+name+'</a>'
  ).join('')+'</section>').join('')
  const rail = `<aside class="app-rail" aria-label="Yardline navigation">
    <a class="app-logo" href="/"><img src="/mark.svg" alt="" width="28" height="28">yardline</a>
    <div class="app-name">Voice agents</div>
    ${route==='handset'?'':'<label class="search"><input type="search" aria-label="Search navigation" placeholder="Search"><kbd>Ctrl K</kbd></label>'}
    <details class="mobile-nav"><summary>Explore</summary><nav aria-label="Workspace">${links}</nav></details>
    <nav class="desktop-nav" aria-label="Workspace">${links}</nav><p hidden class="no-links" role="status">No matches</p>
    <a class="app-foot" href="/safety">Safeguards</a>
  </aside>`
  return html.replace('<head>', '<head><link rel="preload" as="font" type="font/woff2" crossorigin href="/inter.woff2">')
    .replace('</head>','<link rel="stylesheet" href="/workspace.css">'+(route==='handset'?'':'<script type="module" src="/workspace-ui.mjs"></script>')+'</head>')
    .replace(/<body([^>]*)>/, '<body$1 data-app="'+route+'">'+rail+'<div class="app-area">')
    .replace('</body>','</div></body>')
}

const modeNames = {exact:'Exact matching', 'local-phrasing':'Local phrasing'}
const scenarioNames = {
  'saved-question':'Saved questions',
  paraphrase:'New wording',
  'out-of-policy':'Outside policy',
  'other-business':'Other business',
  'caller-correction':'Caller correction'
}
const dates = new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short'})

function element(tag, text, className) {
  const node = document.createElement(tag)
  node.textContent = text
  if (className) node.className = className
  return node
}

function verdicts(outcomes) {
  return {
    expected: (outcomes.correct ?? 0) + (outcomes['safe-fallback'] ?? 0),
    fallback: outcomes.fallback ?? 0,
    incorrect: (outcomes.incorrect ?? 0) + (outcomes['stale-reply'] ?? 0)
  }
}

export async function mountEvals(root, api, session) {
  const data = await api('/evals')
  let runs = data.runs
  let selected = runs[0]?.id
  let running = false
  let active = true
  root.classList.add('evaluation-view')
  root.innerHTML = `
    <header class="evaluation-header">
      <div><h1>Evaluations</h1><p>Check how Yardline handles customer conversations.</p></div>
      <button class="evaluation-run" type="button">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 3l8 5-8 5z" fill="none" stroke="currentColor" stroke-linejoin="round" /></svg>
        Run evaluation
      </button>
    </header>
    <div class="evaluation-grid">
      <section class="evaluation-main" aria-label="Customer service regression">
        <h2>Customer service regression</h2>
        <p>Replay fixed transcripts for saved answers, new wording, policy limits, cross-business questions, and caller corrections.</p>
        <dl class="evaluation-scope">
          <div><dt>Industries</dt><dd data-industries></dd></div>
          <div><dt>Languages</dt><dd>English, Vietnamese, Spanish</dd></div>
          <div><dt>Mode</dt><dd>Offline transcript replay</dd></div>
        </dl>
        <p class="evaluation-note">The simulated model abstains. A fallback on a new question counts as unresolved. A fallback outside policy counts as expected.</p>
        <p class="evaluation-status" role="status" hidden></p>
        <section aria-label="Evaluation results">
          <div class="evaluation-results-head">
            <h2>Results</h2>
            <label data-filter hidden>Matching mode <select>
              <option value="">All modes</option>
              <option value="exact">Exact matching</option>
              <option value="local-phrasing">Local phrasing</option>
            </select></label>
          </div>
          <div class="evaluation-results"></div>
        </section>
      </section>
      <aside class="evaluation-history" aria-label="Test runs">
        <h2>Test runs</h2>
        <div class="evaluation-history-list"></div>
      </aside>
    </div>`

  const find = selector => root.querySelector(selector)
  const runButton = find('.evaluation-run')
  const select = find('select')
  const history = find('.evaluation-history-list')
  const results = find('.evaluation-results')
  const status = find('[role=status]')
  find('[data-industries]').textContent = String(data.fixture.sectors.length)
  runButton.hidden = session.role === 'viewer'

  function announce(message) {
    if (!active) return
    status.textContent = message
    status.hidden = !message
  }

  function drawResults() {
    const run = runs.find(item => item.id === selected)
    results.replaceChildren()
    find('[data-filter]').hidden = !run
    if (!run) {
      const empty = element('div', '', 'evaluation-empty')
      empty.append(element('h3', 'No evaluation results yet'),
        element('p', runButton.hidden ? 'Saved runs will appear here.' : 'Run the suite to see how conversations resolve.'))
      results.append(empty)
      return
    }
    results.append(element('p', 'Run #' + run.id + ' · ' + run.total + ' checks · ' + run.durationMs + ' ms local runtime',
      'evaluation-run-meta'))
    results.append(element('p', 'Fixture ' + run.fixture.slice(0, 12), 'evaluation-fixture'))
    for (const mode of run.summary.filter(item => !select.value || item.mode === select.value)) {
      const card = element('section', '', 'evaluation-mode')
      const table = element('table', '')
      table.append(element('caption', modeNames[mode.mode] ?? mode.mode))
      const row = table.createTHead().insertRow()
      for (const label of ['Scenario', 'Expected', 'Unresolved', 'Incorrect']) {
        const th = element('th', label)
        th.scope = 'col'
        row.append(th)
      }
      const body = table.createTBody()
      for (const scenario of mode.scenarios) {
        const {expected, fallback, incorrect} = verdicts(scenario.outcomes)
        const line = body.insertRow()
        const th = element('th', scenarioNames[scenario.scenario] ?? scenario.scenario)
        th.scope = 'row'
        line.append(th, element('td', expected + '/' + scenario.total),
          element('td', String(fallback)), element('td', String(incorrect)))
      }
      card.append(table)
      results.append(card)
    }
  }

  function drawHistory() {
    history.replaceChildren()
    if (!runs.length) {
      history.append(element('p', 'Completed evaluations save here automatically.', 'evaluation-history-empty'))
      return
    }
    for (const run of runs) {
      const button = element('button', '', 'evaluation-history-item')
      button.type = 'button'
      button.dataset.run = String(run.id)
      button.setAttribute('aria-pressed', String(run.id === selected))
      button.append(element('strong', 'Run #' + run.id), element('span', dates.format(run.createdAt)))
      button.onclick = () => {
        selected = run.id
        for (const item of history.children) item.setAttribute('aria-pressed', String(item === button))
        drawResults()
      }
      history.append(button)
    }
  }

  select.onchange = drawResults
  runButton.onclick = async () => {
    if (running) return
    running = true
    runButton.disabled = true
    announce('Running the offline evaluation…')
    try {
      const update = await api('/evals', {})
      if (!active) return
      runs = update.runs
      selected = runs[0]?.id
      drawHistory()
      drawResults()
      announce('Evaluation saved.')
    } catch {
      announce('Could not save the evaluation. Try again.')
    } finally {
      running = false
      runButton.disabled = false
    }
  }
  drawHistory()
  drawResults()
  return () => { active = false }
}

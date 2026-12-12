const storageKey = 'luna.witness.prototype.v1';
const rand = () =>
  crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
const fresh = (data, sample = false) => ({ id: rand(), title: data.title, drafts: data.drafts, sample, runs: [] });
let state = { studies: [], selected: '', mode: 'design' },
  storageOK = true,
  activeId,
  notice = '';
try {
  const old = JSON.parse(localStorage.getItem(storageKey) || 'null');
  if (old?.studies?.length && old.studies.every((s) => s.id && Array.isArray(s.runs) && compileAccounts(s.drafts)))
    state = old;
} catch {
  storageOK = false;
}
if (!state.studies.length) {
  const s = fresh(example, true);
  state.studies = [s];
  state.selected = s.id;
}
function study() {
  return state.studies.find((s) => s.id === state.selected) || state.studies[0];
}
function run() {
  return study().runs.find((r) => r.id === activeId) || study().runs.at(-1);
}
if (!run()) state.mode = 'design';
function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    storageOK = false;
  }
}
const host = document.getElementById('app');
const ink = ['#086a66', '#976633', '#6d5196', '#456bb1', '#996180', '#538050', '#9a5444', '#4d7773', '#575a84'];
const text = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const btn = (label, act, cls = '', val = '') =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  act +
  '" data-val="' +
  text(val) +
  '">' +
  text(label) +
  '</button>';
const node = (model, i) =>
  '<span class="node" style="--signal:' + ink[i] + '">' + text(model.signals[i]) + '</span>';
function newRun(mode) {
  const r = {
    id: rand(),
    at: new Date().toISOString(),
    type: mode,
    taps: [],
    log: [],
    history: [],
    complete: false,
  };
  study().runs.push(r);
  activeId = r.id;
  state.mode = mode;
  save();
}
function save() {
  persist();
  render();
}
function render() {
  const s = study(),
    m = compileAccounts(s.drafts),
    w = witnessSignals(m),
    r = run();
  const logs = r ? [...observationsFromTaps(m, r.taps), ...r.log] : [];
  const result = interpret(m, logs);
  const hero =
    '<div class="hero"><p class="badge">' +
    (s.sample ? 'Fictional packing-line example' : 'Your observation study') +
    '</p><h1 id="focus" tabindex="-1">' +
    text(s.title) +
    '</h1></div>';
  let body = '';
  const switcher =
    '<div class="switcher"><label>Studies on this device<select id="switch">' +
    state.studies
      .map(
        (x) =>
          '<option value="' +
          text(x.id) +
          '" ' +
          (x.id === s.id ? 'selected' : '') +
          '>' +
          text(x.title) +
          '</option>',
      )
      .join('') +
    '</select></label></div>';
  const history = s.runs.length
    ? '<details><summary>Observations (' +
      s.runs.length +
      ')</summary><ul class="list">' +
      s.runs
        .map(
          (v, i) =>
            '<li>' +
            btn(
              i + 1 + '. ' + new Date(v.at).toLocaleString() + ' · ' + (v.complete ? 'Review' : 'Resume'),
              'open',
              '',
              v.id,
            ) +
            '</li>',
        )
        .join('') +
      '</ul></details>'
    : '';
  if (state.mode === 'edit') {
    body =
      '<section class="card"><h2>Describe competing accounts</h2><p class="lead">Give each account the same observable events in the order you expect them. Put one event on each line. An account is a prediction for one incident.</p><form id="designer"><label>Question<input name="title" required maxlength="150" placeholder="What starts the stop?"></label><div id="accounts"></div><div class="actions">' +
      btn('Add account', 'add') +
      '<button class="primary">Build instrument</button>' +
      btn('Cancel', 'home') +
      '</div><p id="error" role="alert"></p></form></section>';
  } else if (state.mode === 'design') {
    body =
      '<p class="lead">These accounts predict the same event counts. The order changes what you would investigate.</p><div class="grid"><article class="card"><h2>What might happen?</h2>' +
      m.accounts
        .map(
          (v, i) =>
            '<div class="route"><h3>' +
            text(v.name) +
            '</h3><div class="rail">' +
            v.order.map((j) => node(m, j)).join('<span class="arrow" aria-hidden="true">→</span>') +
            '</div></div>',
        )
        .join('') +
      '</article><div class="panel"><article class="card dark"><div class="caption">Observation instrument</div><h2>' +
      (w.length ? 'Watch ' + w.length + ' signals' : 'These accounts look identical') +
      '</h2><p class="muted">' +
      (w.length
        ? 'The smallest set that preserves every observable difference between these accounts.'
        : 'Their predicted event orders match. A new observation or a different prediction is needed.') +
      '</p><div class="rail">' +
      w.map((i) => '<span class="pill">' + text(m.signals[i]) + '</span>').join('') +
      '</div>' +
      (w.length
        ? '<div class="actions">' +
          btn('Start observation', 'live', 'primary') +
          btn('Print blank instrument', 'print') +
          '</div>'
        : '') +
      '</article><article class="card"><h3>Already saw it happen?</h3><div class="actions">' +
      btn('Answer from memory', 'ask') +
      '</div>' +
      history +
      '</article></div></div><div class="actions">' +
      btn('Build with my own events', 'design') +
      '</div>' +
      switcher;
  } else if (r && state.mode === 'live') {
    body =
      '<div class="grid"><article class="card"><div class="caption">On the floor · one incident</div><h2>Record each event as you see it.</h2><p class="muted">Tap in observed order. Leave an event blank if you missed it. Account names stay hidden during observation.</p><div class="pairGrid">' +
      w
        .map(
          (i) =>
            '<button type="button" data-act="tap" data-val="' +
            i +
            '" ' +
            (r.taps.some((t) => t.signal === i) ? 'disabled' : '') +
            '>' +
            text(m.signals[i]) +
            '</button>',
        )
        .join('') +
      '</div><div class="actions">' +
      btn('Finish observation', 'done', 'primary') +
      (r.taps.length ? btn('Undo last tap', 'undo') : '') +
      btn('Something else happened', 'outside') +
      '</div></article><article class="card"><h3>Recorded order</h3><ol class="list">' +
      r.taps.map((t, i) => '<li>' + (i + 1) + '. ' + text(m.signals[t.signal]) + '</li>').join('') +
      '</ol>' +
      (!r.taps.length ? '<p class="muted">Waiting for the first event.</p>' : '') +
      '</article></div>';
  } else if (r && state.mode === 'ask' && result.pair) {
    const p = result.pair;
    body =
      '<article class="card"><div class="caption">One incident · from memory</div><h2>Which did you see first?</h2><div class="pairGrid">' +
      btn(m.signals[p.a], 'answer', '', 'a') +
      btn(m.signals[p.b], 'answer', '', 'b') +
      '</div><div class="actions">' +
      btn('Could not tell', 'answer', 'subtle', 'unknown') +
      btn('Definitely simultaneous', 'answer', 'subtle', 'tie') +
      btn('Something else happened', 'outside') +
      '</div><p class="muted">If these predictions cover the incident and the order is visible, at most ' +
      result.depth +
      ' more ' +
      (result.depth === 1 ? 'comparison is' : 'comparisons are') +
      ' needed.</p></article>';
  } else if (r) {
    const answerText = (p) => {
      const a = result.picked.get(p.key);
      return a === 'tie'
        ? 'Observed together'
        : a === 'unknown'
          ? 'Order unknown'
          : m.signals[a === 'a' ? p.a : p.b] + ' first';
    };
    const count = result.remaining.length,
      seen = [...result.picked.values()].filter((a) => a !== 'unknown').length;
    body =
      '<p class="lead">' +
      (result.outside
        ? 'You reported events outside these accounts. This incident needs another explanation.'
        : !count
          ? 'The recorded order contradicts all of the proposed accounts.'
          : !seen
            ? 'There is no usable order evidence for this incident.'
            : count === 1
              ? 'One account fits the order you recorded. This gives the team a place to investigate.'
              : count + ' accounts still fit. This observation leaves the explanation open.') +
      '</p><div class="grid"><article class="card"><h2>Replay the evidence</h2><p class="muted">Each account is compared with the same incident. Event order alone cannot establish the cause.</p>' +
      m.accounts
        .map(
          (v, i) =>
            '<div class="route"><h3>' +
            text(v.name) +
            '</h3><div class="rail">' +
            v.order.map((j) => node(m, j)).join('<span class="arrow">→</span>') +
            '</div><p class="' +
            (result.remaining.includes(i) ? 'observed' : 'rejected') +
            '">' +
            (result.outside
              ? 'Incident outside model'
              : result.distances[i].length
                ? 'Conflicts with ' +
                  result.distances[i].length +
                  ' recorded ' +
                  (result.distances[i].length === 1 ? 'comparison' : 'comparisons')
                : seen
                  ? 'Fits the observed order'
                  : 'Still possible') +
            '</p>' +
            (result.distances[i].length
              ? '<details><summary>What would have to be different?</summary><ul>' +
                result.distances[i]
                  .map((k) => {
                    const p = m.pairs.find((p) => p.key === k);
                    return (
                      '<li>This account needs ' +
                      text(m.signals[p.before[i] ? p.a : p.b]) +
                      ' before ' +
                      text(m.signals[p.before[i] ? p.b : p.a]) +
                      '.</li>'
                    );
                  })
                  .join('') +
                '</ul></details>'
              : '') +
            '</div>',
        )
        .join('') +
      '</article><article class="card"><h3>Observation record</h3><p class="muted">' +
      (r.type === 'live' ? 'Floor observation' : 'Recalled observation') +
      ' · ' +
      text(new Date(r.at).toLocaleString()) +
      '</p><ul class="list">' +
      m.pairs
        .filter((p) => result.picked.has(p.key))
        .map(
          (p) =>
            '<li><b>' +
            text(m.signals[p.a]) +
            ' / ' +
            text(m.signals[p.b]) +
            '</b><br>' +
            text(answerText(p)) +
            ' ' +
            btn('Correct', 'correct', '', p.key) +
            '</li>',
        )
        .join('') +
      '</ul>' +
      (r.history.length
        ? '<details><summary>Edits (' +
          r.history.length +
          ')</summary><ul>' +
          r.history.map((h) => '<li>' + text(h) + '</li>').join('') +
          '</ul></details>'
        : '') +
      '<div class="actions">' +
      btn('Another incident', 'home', 'primary') +
      btn('Export evidence', 'export') +
      '</div></article></div>';
  }
  host.innerHTML = hero + (notice ? '<p class="alert" role="alert">' + text(notice) + '</p>' : '') + body;
  if (state.mode === 'edit') {
    addDraft();
    addDraft();
  }
  document.getElementById('storage').textContent = storageOK
    ? 'Saved on this device'
    : 'Device storage unavailable · export evidence to keep it';
  const sw = document.getElementById('switch');
  if (sw)
    sw.onchange = () => {
      state.selected = sw.value;
      state.mode = 'design';
      activeId = undefined;
      save();
    };
}
function addDraft() {
  const box = document.getElementById('accounts');
  if (box.children.length >= 6) return;
  const field = document.createElement('fieldset');
  field.innerHTML =
    '<legend>Account ' +
    (box.children.length + 1) +
    '</legend><label>Name<input name="name" maxlength="100" required></label><label>Events in predicted order<textarea name="events" rows="3" maxlength="900" required></textarea></label>';
  box.appendChild(field);
}
host.addEventListener('submit', (e) => {
  if (e.target.id !== 'designer') return;
  e.preventDefault();
  const f = new FormData(e.target);
  const data = {
    title: String(f.get('title')).trim(),
    drafts: f.getAll('name').map((name, i) => ({ name: String(name), sequence: String(f.getAll('events')[i]) })),
  };
  try {
    if (!data.title) throw Error('Enter a question.');
    compileAccounts(data.drafts);
    const s = fresh(data);
    state.studies.push(s);
    state.selected = s.id;
    state.mode = 'design';
    activeId = undefined;
    save();
  } catch (err) {
    document.getElementById('error').textContent = err.message;
  }
});
host.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const a = b.dataset.act,
    v = b.dataset.val,
    s = study(),
    r = run(),
    m = compileAccounts(s.drafts);
  notice = '';
  if (a === 'print') {
    let paper = document.getElementById('paper');
    if (!paper) {
      paper = document.createElement('section');
      paper.id = 'paper';
      document.body.appendChild(paper);
    }
    const signals = witnessSignals(m);
    paper.innerHTML =
      '<p>LUNA · Floor observation</p><h1>' +
      text(s.title) +
      '</h1><p>Line ____________________  Date ______________  Shift __________  Observer ____________________</p><p>One incident per row. Write 1 beside the first signal, 2 beside the next, and so on. Mark a missed signal with ? and a simultaneous pair with the same number. Record unexpected events in the last column.</p><table><thead><tr><th>Incident / time</th>' +
      signals.map((i) => '<th>' + text(m.signals[i]) + '</th>').join('') +
      '<th>Unexpected event or uncertainty</th></tr></thead><tbody>' +
      Array.from(
        { length: 8 },
        (_, i) => '<tr><td>' + (i + 1) + '.</td>' + signals.map(() => '<td></td>').join('') + '<td></td></tr>',
      ).join('') +
      '</tbody></table>';
    window.print();
    return;
  }
  if (a === 'design') state.mode = 'edit';
  if (a === 'home') state.mode = 'design';
  if (a === 'add') {
    addDraft();
    return;
  }
  if (a === 'live' || a === 'ask') {
    newRun(a);
    return;
  }
  if (a === 'open') {
    activeId = v;
    state.mode = run().complete ? 'review' : run().type;
  }
  if (a === 'tap' && !r.complete && !r.taps.some((t) => t.signal === Number(v)))
    r.taps.push({ signal: Number(v), at: new Date().toISOString() });
  if (a === 'undo' && !r.complete) {
    const t = r.taps.pop();
    if (t) r.history.push(new Date().toISOString() + ' · removed last tap: ' + m.signals[t.signal]);
  }
  if (a === 'outside') {
    r.log.push({ key: 'outside', at: new Date().toISOString() });
    r.complete = true;
    state.mode = 'review';
  }
  if (a === 'done') {
    r.complete = true;
    state.mode = 'review';
  }
  if (a === 'answer') {
    const p = interpret(m, r.log).pair;
    if (!p) return;
    r.log.push({ key: p.key, answer: v, at: new Date().toISOString() });
    if (!interpret(m, r.log).pair) {
      r.complete = true;
      state.mode = 'review';
    }
  }
  if (a === 'correct') {
    const p = m.pairs.find((p) => p.key === v);
    const li = b.closest('li');
    if (!p || !li) return;
    li.replaceChildren(document.createTextNode('Correct this observation: '));
    for (const [answer, label] of [
      ['a', m.signals[p.a] + ' first'],
      ['b', m.signals[p.b] + ' first'],
      ['unknown', 'Order unknown'],
      ['tie', 'Observed together'],
    ]) {
      const el = document.createElement('button');
      el.textContent = label;
      el.onclick = () => {
        const prior = interpret(m, [...observationsFromTaps(m, r.taps), ...r.log]).picked.get(v);
        const at = new Date().toISOString();
        r.history.push(at + ' · ' + m.signals[p.a] + ' / ' + m.signals[p.b] + ': ' + prior + ' → ' + answer);
        r.log.push({ key: v, answer, at });
        save();
      };
      li.append(el);
    }
    return;
  }
  if (a === 'export') {
    const log = [...observationsFromTaps(m, r.taps), ...r.log],
      out = interpret(m, log);
    const file = {
      question: s.title,
      fictional: s.sample,
      forecasts: s.drafts,
      incident: r,
      signals: m.signals,
      matchingAccounts: out.remaining.map((i) => m.accounts[i].name),
      basis: 'Recorded order only. A match does not establish cause.',
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
      url = URL.createObjectURL(blob),
      link = document.createElement('a');
    link.href = url;
    link.download = 'luna-observation.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  save();
});
render();

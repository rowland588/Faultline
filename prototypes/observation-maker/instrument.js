/* A forecast is a sequence of observable events in one incident. */
export function compileAccounts(drafts) {
  if (drafts.length < 2 || drafts.length > 6) throw Error('Enter between two and six accounts.');
  const names = new Set();
  const canon = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const signals = [];
  const index = new Map();
  const accounts = drafts.map((a, i) => {
    const name = a.name.trim();
    if (!name || names.has(canon(name))) throw Error('Give each account a different name.');
    names.add(canon(name));
    const events = a.sequence
      .split(/\s*(?:→|->|\n)\s*/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (events.length < 2 || events.length > 9 || new Set(events.map(canon)).size !== events.length)
      throw Error('Use two to nine distinct events per account, once each.');
    const order = events.map((x) => {
      const k = canon(x);
      if (!index.has(k)) {
        if (i) throw Error('Use the same observable events in each account. Their order can differ.');
        index.set(k, signals.length);
        signals.push(x);
      }
      return index.get(k);
    });
    if (order.length !== signals.length) throw Error('Each account must contain the same events.');
    return { name, order };
  });
  const pairs = [];
  for (let a = 0; a < signals.length; a++)
    for (let b = a + 1; b < signals.length; b++) {
      const before = accounts.map((m) => m.order.indexOf(a) < m.order.indexOf(b));
      pairs.push({
        key: a + '-' + b,
        a,
        b,
        before,
        horizon: Math.max(...accounts.map((m) => Math.min(m.order.indexOf(a), m.order.indexOf(b)))),
      });
    }
  return { accounts, signals, pairs };
}

export function interpret(model, log) {
  const picked = new Map();
  let outside = false;
  for (const item of log) {
    if (item.key === 'outside') {
      outside = true;
      continue;
    }
    const pair = model.pairs.find((p) => p.key === item.key);
    if (pair && ['a', 'b', 'unknown', 'tie'].includes(item.answer)) picked.set(item.key, item.answer);
  }
  const comparisons = model.pairs.filter((p) => picked.has(p.key));
  const distances = model.accounts.map((_, i) =>
    comparisons
      .filter((p) => {
        const obs = picked.get(p.key);
        return obs === 'tie' || (obs !== 'unknown' && (obs === 'a') !== p.before[i]);
      })
      .map((p) => p.key),
  );
  const remaining = model.accounts.map((_, i) => i).filter((i) => !outside && !distances[i].length);
  const available = model.pairs.filter((p) => !picked.has(p.key));
  // A comparison used higher in the decision tree is constant in each of its
  // children. Memoising by the surviving accounts therefore suffices.
  const cache = new Map();
  function plan(ids) {
    const key = ids.join(',');
    if (cache.has(key)) return cache.get(key);
    let best = { depth: 0, sum: 0, pair: null };
    for (const pair of available) {
      const left = ids.filter((i) => pair.before[i]),
        right = ids.filter((i) => !pair.before[i]);
      if (!left.length || !right.length) continue;
      const l = plan(left),
        r = plan(right);
      const depth = 1 + Math.max(l.depth, r.depth),
        sum = ids.length + l.sum + r.sum;
      if (
        !best.pair ||
        depth < best.depth ||
        (depth === best.depth && (sum < best.sum || (sum === best.sum && pair.horizon < best.pair.horizon)))
      )
        best = { depth, sum, pair };
    }
    cache.set(key, best);
    return best;
  }
  return { remaining, distances, outside, picked, ...plan(remaining) };
}

export const example = {
  title: 'What starts the packing-line stop?',
  drafts: [
    { name: 'The infeed starves first', sequence: 'Infeed empties → Wrapper slows → Outfeed fills → Line stops' },
    { name: 'The outfeed blocks first', sequence: 'Outfeed fills → Wrapper slows → Infeed empties → Line stops' },
    { name: 'The wrapper slows first', sequence: 'Wrapper slows → Infeed empties → Outfeed fills → Line stops' },
  ],
};

// Find the fewest physical signals an observer must follow from the start of one incident.
// Distinguishable accounts must stay distinguishable after projecting onto those signals.
export function witnessSignals(model) {
  const { accounts, signals, pairs } = model;
  const separations = [];
  for (let i = 0; i < accounts.length; i++)
    for (let j = i + 1; j < accounts.length; j++) {
      const options = pairs.filter((p) => p.before[i] !== p.before[j]).map((p) => (1 << p.a) | (1 << p.b));
      if (options.length) separations.push(options);
    }
  let best = null;
  for (let bits = 0; bits < 1 << signals.length; bits++) {
    const indexes = signals.map((_, i) => i).filter((i) => bits & (1 << i));
    if (best && indexes.length >= best.length) continue;
    if (separations.every((opts) => opts.some((mask) => (bits & mask) === mask))) best = indexes;
  }
  return best ?? [];
}

export function observationsFromTaps(model, taps) {
  const positions = new Map(taps.map((tap, i) => [tap.signal, i]));
  return model.pairs
    .filter((p) => positions.has(p.a) && positions.has(p.b))
    .map((p) => ({
      key: p.key,
      answer: positions.get(p.a) < positions.get(p.b) ? 'a' : 'b',
    }));
}

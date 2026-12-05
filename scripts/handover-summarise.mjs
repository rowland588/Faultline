let body = '';
process.stdin.on('data', chunk => { body += chunk; });
process.stdin.on('end', () => {
  const split = body.lastIndexOf('\n');
  const http = Number(body.slice(split + 1).trim());
  let answer = {};
  try { answer = JSON.parse(body.slice(0, split).trim()); } catch { answer = {}; }
  const model = typeof answer.model === 'string' ? answer.model : '';
  const why = typeof answer.why === 'string' ? answer.why.slice(0, 180) : '';
  const requested = typeof answer.requested === 'string' ? answer.requested : '';
  const code = typeof answer.code === 'string' ? answer.code : null;
  process.stdout.write(JSON.stringify({
    http, ok: answer.ok === true, off: answer.off === true, code, model, requested, why,
  }) + '\n');
});

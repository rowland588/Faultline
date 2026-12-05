let body = '';
process.stdin.on('data', chunk => { body += chunk; });
process.stdin.on('end', () => {
  try {
    const parsed = JSON.parse(body);
    const row = Array.isArray(parsed) ? parsed[0] : parsed?.[0];
    const key = String(row?.cron_key ?? '');
    if (key.length < 20) process.exit(1);
    process.stdout.write(key);
  } catch {
    process.exit(1);
  }
});

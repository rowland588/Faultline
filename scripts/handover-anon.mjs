import fs from 'node:fs';

const source = fs.readFileSync(new URL('./eval/luna-real.mjs', import.meta.url), 'utf8');
const match = source.match(/LUNA_EVAL_ANON \?\? '([^']+)'/);
if (!match) process.exit(1);
process.stdout.write(match[1]);

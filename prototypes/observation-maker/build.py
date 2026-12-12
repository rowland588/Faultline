from pathlib import Path
import argparse
parser=argparse.ArgumentParser()
parser.add_argument("output", type=Path, help="Standalone HTML file to create")
args=parser.parse_args()
p=Path(__file__).parent
logic=(p/'instrument.js').read_text().replace('export function ','function ').replace('export const ','const ')
html='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna · Catch the difference</title><style>'''+(p/'screen.css').read_text()+'''</style><header><div class="brand"><i class="mark" aria-hidden="true"></i><strong>LUNA</strong></div><span>Catch the difference</span></header><main id="app"></main><footer id="storage" aria-live="polite"></footer><script type="module">'''+logic+'\n'+(p/'app.js').read_text()+'''</script></html>'''
args.output.write_text(html)

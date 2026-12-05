/* WHEN LUNA OPENS SHE SAYS THE ONE THING THAT WANTS THE PERSON (5 December 2026, rung 4).
 *
 * One customer in hand, and her page in view. The sentence is Today's briefing, worked in code. Show me writes that sentence
 * into the conversation and the caller opens the page the briefing already points at. OK puts this sentence away on this
 * device until the words change. Several customers and none in hand: nothing is said, so one business's life stays with it.
 * A clear day is silent. */
import { useEffect, useState } from 'react';
import { useClientScope } from '../lib/activeClient';
import type { BriefItem } from '../lib/today';
import { onDataChange } from '../db';
import { useRoute } from '../state/useRoute';
import { Icon } from '../ui/Icon';
import { openingBrief } from './picture';
import { ackList, matterId, openingMatter, readAcked } from './standsFirst';

const ACK = 'faultline.stands.ack';

function loadAck(): Set<string> {
  try { return readAcked(localStorage.getItem(ACK)); } catch { return new Set(); }
}
function saveAck(id: string): void {
  try { localStorage.setItem(ACK, JSON.stringify(ackList([...loadAck()], id))); } catch { /* a private window: the note returns next open */ }
}

export function StandsNews({ onShow }: { onShow: (item: BriefItem) => void }) {
  const cs = useClientScope();
  const client = cs.filtering || cs.clients.length === 1 ? cs.client : '';
  const route = useRoute();
  const here = route.name === 'ai' || route.name === 'home';
  const [item, setItem] = useState<BriefItem | undefined>();

  useEffect(() => {
    if (!cs.ready || !here || !client) { setItem(undefined); return; }
    let live = true;
    const run = async () => {
      const brief = await openingBrief(Date.now(), client).catch(() => [] as BriefItem[]);
      const next = openingMatter(brief, loadAck(), client);
      if (live) setItem(next);
    };
    void run();
    const stop = onDataChange(() => { if (live) void run(); });
    return () => { live = false; stop(); };
  }, [cs.ready, here, client]);

  if (!item) return null;
  const put = () => { saveAck(matterId(client, item)); setItem(undefined); };
  return (
    <section className="ai-news" aria-label="What wants you since you were last here" data-stands-first>
      <p className="ai-news-h"><Icon name="spark" size={14} /><b>{item.word}</b></p>
      <ul className="ai-news-l">
        <li className="ai-news-row">
          <span className="ai-news-w">{item.says}</span>
          <span className="ai-news-acts">
            <button type="button" className="btn btn-primary btn-sm" data-stands-show onClick={() => { const shown = item; put(); onShow(shown); }}>Show me</button>
            <button type="button" className="btn btn-sm" data-stands-ok aria-label="OK — put this away" onClick={put}>OK</button>
          </span>
        </li>
      </ul>
    </section>
  );
}

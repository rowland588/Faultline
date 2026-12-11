import { type ReactNode, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { useBackCloses } from './backCloses';

/** A bottom sheet — the switcher, menus, quick edits. Tap the scrim to close.
 *  On Luna env (`html[data-luna-product]`) it is a full-height column instead
 *  (`data-env-column`) — never a bottom overlay over the empty orb.
 *  Rendered via a PORTAL to <body>: a sheet opened from inside the sticky top
 *  bar would otherwise be trapped in that bar's stacking context (z 20) and
 *  sit BELOW the bottom tab bar (z 30) — leaving its lowest rows ("Sign out",
 *  "Delete this workspace") visible but untappable wherever they overlap. */
/** THE SAME WAY OUT OF EVERY SHEET, for the ones that draw their own panel
 *  (the lever tree's Fill from the board, Build the conditions, Add from the
 *  board, Type a list): Escape closes it, and so does a tap on the dimmed
 *  page around it — not a tap inside it, and not the tap that opened it.
 *  Spread the result onto the backdrop element. */
export function useDismiss(onClose: () => void, open = true): { onClick: (e: React.MouseEvent) => void } {
  const openedAt = useRef(Date.now());
  useEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);
  return { onClick: e => { if (e.target === e.currentTarget && Date.now() - openedAt.current > 450) onClose(); } };
}

let sheetLocks=0;
let originalOverflow='';

export function Sheet({ open, onClose, title, children, side, suspended }: {
  open: boolean; onClose: () => void; title?: string; children: ReactNode;
  /** Luna env hamburger: a left drawer (ChatGPT ☰), not the right column Settings uses. */
  side?: 'left';
  /** Keep the draft and its Back entry while another page is in front. */
  suspended?: boolean;
}) {
  /* A SHEET OPENED BY A TAP must not be shut by the same tap. On a phone the
     click that follows a touch lands where the finger was — and the sheet's
     scrim is now under it — so a shape drawn with a tap opened its naming
     sheet and closed it in the same instant. Taps in the first moment after
     opening are not taken as "close". */
  const openedAt = useRef(0);
  useEffect(() => { if (open) openedAt.current = Date.now(); }, [open]);
  /* The back button closes the sheet and leaves the page where it was
     (ui/backCloses) — as it closes a record's drawer. */
  useBackCloses(open, onClose, suspended !== undefined);
  const portal=useRef<HTMLDivElement>(null);
  const close=useRef(onClose);
  close.current=onClose;
  useEffect(() => {
    if (!open || suspended) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog:modal')) return;
      const sheets=document.querySelectorAll('[data-sheet-portal]');
      if (portal.current===sheets[sheets.length-1]) close.current();
    };
    window.addEventListener('keydown', onKey);
    if (sheetLocks++===0) {
      originalOverflow=document.body.style.overflow;
      document.body.style.overflow='hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKey);
      if (--sheetLocks===0) document.body.style.overflow=originalOverflow;
    };
  }, [open,suspended]);

  if (!open || suspended) return null;
  /* Luna env: a full-height column (desk) or the whole page (phone) — never a bottom overlay over the empty orb
     (24 November, T-47 — ChatGPT-like; docs/LUNAR-ENVIRONMENT.md). Factory pages keep the bottom sheet. */
  const envCol = typeof document !== 'undefined' && document.documentElement.getAttribute('data-luna-product') === 'on';
  const left = envCol && side === 'left';
  return createPortal(
    <div ref={portal} data-sheet-portal="" className="sheet-scrim" {...(envCol ? { 'data-env-column': '' } : {})} {...(left ? { 'data-env-drawer': 'left' } : {})} onClick={() => { if (Date.now() - openedAt.current > 450) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        {/* A WAY OUT OF EVERY SHEET (Rowland, 13 October: "when I click on the
            PDF, I can't get out of it. There's no X mark"). A sheet with more in
            it than the screen holds — a card preview, a long editor — grew to
            the top, leaving no page around it to tap; its head stays put as it
            scrolls, the × always there. */}
        <div className="sheet-head ep-drawer-head">
          <div className="sheet-grip" />
          <div className="sheet-head-row">
            {title ? <div className="sheet-title">{title}</div> : <span />}
            <button type="button" className="sheet-x" onClick={onClose} aria-label="Close"><Icon name="close" size="1.1em" /></button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** A tappable row inside a sheet. */
/** `value`: a short word at the row's right (On, a name, a count) — where a row needs no sentence under it (the Account sheet, 20 November). */
export function SheetRow({ label, hint, value, danger, icon, onClick }: {
  label: string; hint?: string; value?: string; danger?: boolean; icon?: IconName; onClick: () => void;
}) {
  return (
    <button type="button" className={'sheet-row' + (danger ? ' danger' : '')} onClick={onClick}>
      <span>{icon && <><Icon name={icon} size="1.15em" /> </>}{label}</span>
      {hint && <span className="sheet-row-hint">{hint}</span>}
      {value && <span className="sheet-row-value">{value}</span>}
    </button>
  );
}

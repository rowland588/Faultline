import { PRODUCT } from '../lib/product';

export function LogoMark({ size = 28 }: { size?: number; id?: string }) {
  return <img width={size} height={size} src="/mark.svg" alt={PRODUCT.name} className="logo-mark" />;
}

export function Wordmark({ size = 34 }: { size?: number }) {
  return <div className="wordmark"><LogoMark size={size} /><span className="wordmark-name">{PRODUCT.mark}</span></div>;
}

export function BootSplash() {
  return <div className="splash"><div className="splash-mark"><LogoMark size={46} /></div></div>;
}

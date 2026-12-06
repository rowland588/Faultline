/* The maker's published rates, on this device. A cloud table is not added: a half-synced rate would be worse than an honest local one. */
import type { MakerRate } from '../lib/makerRate';
import { getDB, signalWrite } from './core';
import { now } from '../lib/ids';

export async function listMakerRates(): Promise<MakerRate[]> {
  return (await (await getDB()).getAll('maker_rates')).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getMakerRate(id: string): Promise<MakerRate | undefined> {
  return (await getDB()).get('maker_rates', id);
}

export async function putMakerRate(row: MakerRate): Promise<void> {
  await (await getDB()).put('maker_rates', { ...row, updatedAt: row.updatedAt || now() });
  signalWrite();
}

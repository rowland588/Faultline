/* Re-attaching a workbook that is already read says so when the copy for other devices fails.
 * The downtime receipt is a second summary: it is skipped when the loss report already took the file. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../db/blobs', () => ({ putBlob: vi.fn() }));
vi.mock('../../../db', () => ({ patchStudy: vi.fn(async () => undefined), listAllStudies: vi.fn(async () => []) }));

import { putBlob } from '../../../db/blobs';
import { downtimeBesideLoss, importDowntimeUnlessLossTook, keepFailedSaid, keepWorkbookCopy } from '../carry';

beforeEach(() => { vi.mocked(putBlob).mockReset(); });

describe('keeping a workbook that is already read', () => {
  it('says the copy failed and does not pretend the file was never read', async () => {
    vi.mocked(putBlob).mockRejectedValueOnce(new Error('the device storage is full'));
    const got = await keepWorkbookCopy('src-1', 'wb-1', new File(['x'], 'stops.xlsx'));
    expect(got).toEqual({ ok: false, said: keepFailedSaid('stops.xlsx', 'the device storage is full') });
    if (!got.ok) {
      expect(got.said).toMatch(/already read on this device/);
      expect(got.said).toMatch(/could not be kept for your other devices/);
      expect(got.said).toMatch(/the device storage is full/);
    }
  });

  it('keeps a normal file', async () => {
    vi.mocked(putBlob).mockResolvedValueOnce(undefined);
    await expect(keepWorkbookCopy('src-1', 'wb-1', new File(['x'], 'stops.xlsx'))).resolves.toEqual({ ok: true, kept: 'kept' });
  });

  it('a file with no register record stays on this device', async () => {
    await expect(keepWorkbookCopy(undefined, 'wb-1', new File(['x'], 'stops.xlsx'))).resolves.toEqual({ ok: true, kept: 'too-big' });
    expect(putBlob).not.toHaveBeenCalled();
  });
});

describe('one summary when the loss report took the file', () => {
  const csv = { name: 'stops.csv', size: 120 };

  it('does not run the downtime import, which would append a second Read a downtime file receipt', async () => {
    const run = vi.fn(async () => ({ took: true, says: 'Read “stops.csv” in code: 4 rows' }));
    await importDowntimeUnlessLossTook(csv, true, run);
    expect(run).not.toHaveBeenCalled();
    expect(downtimeBesideLoss(csv, true)).toBe(false);
    expect(downtimeBesideLoss({ name: 'week.xlsx', size: 200 }, true)).toBe(false);
    expect(downtimeBesideLoss({ name: 'week.xlsm', size: 200 }, true)).toBe(false);
    expect(downtimeBesideLoss({ name: 'week.tsv', size: 200 }, true)).toBe(false);
  });

  it('still imports a small csv, tsv, xlsx or xlsm when the loss report did not take it', async () => {
    const run = vi.fn(async () => ({ took: true }));
    await importDowntimeUnlessLossTook(csv, false, run);
    expect(run).toHaveBeenCalledOnce();
    expect(downtimeBesideLoss({ name: 'week.xlsx', size: 8 * 1024 * 1024 }, false)).toBe(true);
    expect(downtimeBesideLoss({ name: 'week.XLSM', size: 10 }, false)).toBe(true);
    expect(downtimeBesideLoss({ name: 'week.tsv', size: 10 }, false)).toBe(true);
    expect(downtimeBesideLoss({ name: 'week.xls', size: 10 }, false)).toBe(false);
    expect(downtimeBesideLoss({ name: 'notes.pdf', size: 10 }, false)).toBe(false);
    expect(downtimeBesideLoss({ name: 'stops.csv', size: 8 * 1024 * 1024 + 1 }, false)).toBe(false);
    const failing = vi.fn(async () => { throw new Error('not a table'); });
    await expect(importDowntimeUnlessLossTook(csv, false, failing)).resolves.toBeUndefined();
  });
});

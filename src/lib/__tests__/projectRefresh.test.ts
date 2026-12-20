// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { ensureProjects } from '../../db';
import type { Project } from '../../types';
import { useProjects } from '../useProjects';

const db = vi.hoisted(() => ({ version: 0, listeners: new Set<() => void>() }));
vi.mock('../../db', () => ({
  dataVersion: () => db.version,
  ensureProjects: vi.fn(),
  onDataChange: (notify: () => void) => {
    db.listeners.add(notify);
    return () => db.listeners.delete(notify);
  },
}));

function Picker() {
  const { loading, projects } = useProjects();
  return loading ? 'Loading' : projects.map(p => p.name).join(',');
}

it('shares overlapping project reads, skips late rows and seeds a new picker while it refreshes', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  const container = document.createElement('div');
  const root = createRoot(container);
  const render = (n: number) => root.render(Array.from({ length: n }, (_, key) => createElement(Picker, { key })));
  const finish: ((rows: Project[]) => void)[] = [];
  vi.mocked(ensureProjects).mockImplementation(() => new Promise(resolve => finish.push(resolve)));
  try {
    await act(async () => render(2));
    expect(finish).toHaveLength(1);
    db.version++;
    db.listeners.forEach(notify => notify());
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(finish).toHaveLength(2);
    await act(async () => finish[0]([{ name: 'Old' } as Project]));
    expect(container.textContent).toBe('LoadingLoading');
    await act(async () => render(3));
    expect(finish).toHaveLength(2);
    await act(async () => finish[1]([{ name: 'New' } as Project]));
    expect(container.textContent).toBe('NewNewNew');
    await act(async () => render(4));
    expect(container.textContent).toBe('NewNewNewNew');
    expect(finish).toHaveLength(3);
    await act(async () => finish[2]([]));
    db.listeners.forEach(notify => notify());
    await act(async () => root.unmount());
    vi.advanceTimersByTime(300);
    expect(finish).toHaveLength(3);
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

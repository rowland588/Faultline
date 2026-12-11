import { describe, expect, it } from 'vitest';
import { navigationIntent, recordMatches } from '../voiceNavigation';
import type { CapRef } from '../../capabilities/types';

describe('voice navigation', () => {
  it('recognises a spoken route and a direct project name', () => {
    expect(navigationIntent('Luna, open Projects, go to Cellox improvement, open it.')).toEqual({ kind: 'project', name: 'Cellox improvement' });
    expect(navigationIntent('Open project named Packing week')).toEqual({ kind: 'project', name: 'Packing week' });
    expect(navigationIntent('Luna, open my dashboards')).toEqual({ kind: 'section', label: 'Dashboards', href: '/ai/dashboards' });
    expect(navigationIntent('Open projects')).toEqual({ kind: 'section', label: 'Projects', href: '/projects' });
    expect(navigationIntent('Go to Line 2 commissioning open it', true)).toEqual({ kind: 'project', name: 'Line 2 commissioning' });
    expect(navigationIntent('Go to Actions')).toEqual({ kind: 'section', label: 'Actions', href: '/actions' });
    expect(navigationIntent('Go to Packing week, open it', true)).toEqual({ kind: 'project', name: 'Packing week' });
    expect(navigationIntent('Go to Packing week, open it')).toBeNull();
    expect(navigationIntent('Show me the projects on Line 2')).toBeNull();
  });

  it('opens the named work picker for the floor, and keeps site and line requests distinct', () => {
    for (const words of ['Luna, open the Factory', 'show the production lines', 'go to the sites']) {
      expect(navigationIntent(words, true)).toEqual({ kind: 'lines', query: '' });
    }
    expect(navigationIntent('Open site Hull')).toEqual({ kind: 'site', query: 'Hull' });
    expect(navigationIntent('Open the line named Cellox A')).toEqual({ kind: 'line', name: 'Cellox A' });
  });

  it('only selects a project from scoped search results, and preserves ambiguity', () => {
    const refs = [
      { kind: 'line', id: 'l', label: 'Packing', href: '/lines/l' },
      { kind: 'project', id: 'p1', label: 'Packing week', href: '/project/p1' },
      { kind: 'project', id: 'p2', label: 'Packing recovery', href: '/project/p2' },
    ] as CapRef[];
    expect(recordMatches('project', 'Packing week', refs).map(r => r.id)).toEqual(['p1']);
    expect(recordMatches('project', 'Packing', refs).map(r => r.id)).toEqual(['p1', 'p2']);
    expect(recordMatches('project', 'No such project', refs)).toEqual([]);
    expect(recordMatches('line', 'Packing', refs).map(r => r.id)).toEqual(['l']);
  });
});

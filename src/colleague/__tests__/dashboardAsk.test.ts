import { describe, expect, it } from 'vitest';
import { dashboardAsked } from '../autoChart';
import { wantsLiveTracking } from '../dashboardTracking';

describe('a dashboard asked for in ordinary words', () => {
  it('hears generate, the KPIs in the file, and the KPIs they name', () => {
    expect(dashboardAsked('generate a dashboard for continuous tracking on the KPIs you see in the data you are connected to')).toBe(true);
    expect(dashboardAsked('track the KPIs I want: OEE, downtime and good packs')).toBe(true);
    expect(dashboardAsked('I want a dashboard of downtime')).toBe(true);
    expect(dashboardAsked('what does the dashboard from yesterday show')).toBe(false);
    expect(dashboardAsked("don't make a dashboard")).toBe(false);
  });

  it('turns tracking on when they asked it to keep going', () => {
    expect(wantsLiveTracking('generate a dashboard for continuous tracking on the KPIs')).toBe(true);
    expect(wantsLiveTracking('make a dashboard of downtime')).toBe(false);
  });
});

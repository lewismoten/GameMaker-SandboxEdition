import { describe, expect, it } from 'vitest';
import { FILE_ORDER } from './fileKinds';
import { ASSET_GROUPS, groupedKinds, groupedOrder } from './assetGroups';

describe('Overview groups', () => {
  it('name every kind exactly once', () => {
    const all = ASSET_GROUPS.flatMap((g) => g.kinds);
    expect([...all].sort()).toEqual([...FILE_ORDER].sort());
    expect(groupedKinds()).toBe(ASSET_GROUPS);
  });

  it('give the side file list and Add a file one order, game first', () => {
    const order = groupedOrder();
    expect([...order].sort()).toEqual([...FILE_ORDER].sort());
    expect(order[0]).toBe('gam');
    expect(order.indexOf('map')).toBeLessThan(order.indexOf('pal'));
  });
});

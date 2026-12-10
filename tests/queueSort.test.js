import { describe, it, expect } from 'vitest';
import { QUEUE_SORT_KEYS, sortQueueEntries } from '../src/utils/queueSort.js';

const entry = (sku, name, templateId, qty = 1) => ({
  item: { sku, name },
  templateId,
  qty,
});

const queue = [
  entry('CAM-10', 'Zed Camera', 't2', 3),
  entry('CAM-2', 'Alpha Camera', 't4', 1),
  entry('LNS-1', 'Lens', 't2l', 10),
];

describe('sortQueueEntries', () => {
  it('keeps queue order and original indexes by default', () => {
    expect(sortQueueEntries(queue).map(({ idx }) => idx)).toEqual([0, 1, 2]);
    expect(sortQueueEntries(queue, { key: 'unknown' }).map(({ idx }) => idx)).toEqual([0, 1, 2]);
  });

  it('sorts SKUs numerically, not alphabetically', () => {
    const skus = sortQueueEntries(queue, { key: 'sku' }).map(({ entry: e }) => e.item.sku);
    expect(skus).toEqual(['CAM-2', 'CAM-10', 'LNS-1']);
  });

  it('sorts names, templates and quantities', () => {
    expect(sortQueueEntries(queue, { key: 'name' }).map(({ entry: e }) => e.item.name)).toEqual([
      'Alpha Camera',
      'Lens',
      'Zed Camera',
    ]);
    expect(sortQueueEntries(queue, { key: 'qty' }).map(({ entry: e }) => e.qty)).toEqual([
      1, 3, 10,
    ]);
    expect(
      sortQueueEntries(queue, { key: 'template' }).map(({ entry: e }) => e.templateId)
    ).toEqual(['t2', 't4', 't2l']);
  });

  it('sorts sizes by width and then height', () => {
    const sizes = sortQueueEntries(queue, { key: 'size' }).map(({ entry: e }) => e.templateId);
    expect(sizes).toEqual(['t2', 't2l', 't4']);
  });

  it('reverses the order on desc but keeps ties in queue order', () => {
    const desc = sortQueueEntries(queue, { key: 'sku', dir: 'desc' }).map(
      ({ entry: e }) => e.item.sku
    );
    expect(desc).toEqual(['LNS-1', 'CAM-10', 'CAM-2']);

    const tied = [entry('B', 'Same', 't3', 1), entry('A', 'Same', 't3', 1)];
    expect(sortQueueEntries(tied, { key: 'name' }).map(({ entry: e }) => e.item.sku)).toEqual([
      'B',
      'A',
    ]);
  });

  it('does not mutate the queue and keeps every entry addressable', () => {
    const before = queue.map(e => e.item.sku);
    const sorted = sortQueueEntries(queue, { key: 'qty', dir: 'desc' });
    expect(queue.map(e => e.item.sku)).toEqual(before);
    expect(sorted.map(({ idx }) => idx).sort()).toEqual([0, 1, 2]);
    expect(new Set(QUEUE_SORT_KEYS).has('sku')).toBe(true);
  });
});

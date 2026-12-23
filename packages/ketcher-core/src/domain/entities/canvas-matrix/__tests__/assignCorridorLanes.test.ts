import { assignCorridorLanes } from '../assignCorridorLanes';

describe('assignCorridorLanes', () => {
  it('reuses lane 0 for disjoint intervals', () => {
    const lanes = assignCorridorLanes([
      { id: 'a', corridorKey: 'gap-h:0', start: 0, end: 1 },
      { id: 'b', corridorKey: 'gap-h:0', start: 3, end: 4 },
    ]);

    expect(lanes.get('a')).toEqual({
      corridorKey: 'gap-h:0',
      laneIndex: 0,
      totalLanes: 1,
    });
    expect(lanes.get('b')).toEqual({
      corridorKey: 'gap-h:0',
      laneIndex: 0,
      totalLanes: 1,
    });
  });

  it('assigns the inner of nested spans lane 0 and the outer span lane 1', () => {
    const lanes = assignCorridorLanes([
      { id: 'outer', corridorKey: 'gap-h:0', start: 0, end: 10 },
      { id: 'inner', corridorKey: 'gap-h:0', start: 2, end: 3 },
    ]);

    expect(lanes.get('inner')?.laneIndex).toBe(0);
    expect(lanes.get('outer')?.laneIndex).toBe(1);
    expect(lanes.get('inner')?.totalLanes).toBe(2);
    expect(lanes.get('outer')?.totalLanes).toBe(2);
  });

  it('assigns distinct lanes to intervals touching at an endpoint (inclusive overlap)', () => {
    const lanes = assignCorridorLanes([
      { id: 'a', corridorKey: 'gap-h:0', start: 0, end: 2 },
      { id: 'b', corridorKey: 'gap-h:0', start: 2, end: 4 },
    ]);

    expect(lanes.get('a')?.laneIndex).not.toBe(lanes.get('b')?.laneIndex);
    expect(lanes.get('a')?.totalLanes).toBe(2);
    expect(lanes.get('b')?.totalLanes).toBe(2);
  });

  it('assigns distinct lanes to partially overlapping intervals', () => {
    const lanes = assignCorridorLanes([
      { id: 'a', corridorKey: 'gap-h:0', start: 0, end: 3 },
      { id: 'b', corridorKey: 'gap-h:0', start: 2, end: 5 },
      { id: 'c', corridorKey: 'gap-h:0', start: 6, end: 7 },
    ]);

    expect(lanes.get('a')?.laneIndex).toBe(0);
    expect(lanes.get('b')?.laneIndex).toBe(1);
    expect(lanes.get('c')?.laneIndex).toBe(0);
    expect(lanes.get('c')?.totalLanes).toBe(1);
  });

  it('keeps corridors independent', () => {
    const lanes = assignCorridorLanes([
      { id: 'a', corridorKey: 'gap-h:0', start: 0, end: 5 },
      { id: 'b', corridorKey: 'gap-h:1', start: 0, end: 5 },
    ]);

    expect(lanes.get('a')?.laneIndex).toBe(0);
    expect(lanes.get('b')?.laneIndex).toBe(0);
    expect(lanes.get('a')?.totalLanes).toBe(1);
    expect(lanes.get('b')?.totalLanes).toBe(1);
  });

  it('breaks ties deterministically by span, start, then id', () => {
    const intervals = [
      { id: 'b', corridorKey: 'gap-h:0', start: 0, end: 2 },
      { id: 'a', corridorKey: 'gap-h:0', start: 0, end: 2 },
      { id: 'c', corridorKey: 'gap-h:0', start: 1, end: 3 },
    ];

    const first = assignCorridorLanes(intervals);
    const second = assignCorridorLanes([...intervals].reverse());

    expect(first).toEqual(second);
    expect(first.get('a')?.laneIndex).toBe(0);
    expect(first.get('b')?.laneIndex).toBe(1);
    expect(first.get('c')?.laneIndex).toBe(2);
    expect(first.get('a')?.totalLanes).toBe(3);
  });

  it('normalizes reversed span endpoints', () => {
    const lanes = assignCorridorLanes([
      { id: 'a', corridorKey: 'gap-h:0', start: 5, end: 0 },
      { id: 'b', corridorKey: 'gap-h:0', start: 3, end: 4 },
    ]);

    // b is the shorter (inner) span regardless of endpoint order.
    expect(lanes.get('b')?.laneIndex).toBe(0);
    expect(lanes.get('a')?.laneIndex).toBe(1);
  });

  it('returns an empty map for no intervals', () => {
    expect(assignCorridorLanes([]).size).toBe(0);
  });
});

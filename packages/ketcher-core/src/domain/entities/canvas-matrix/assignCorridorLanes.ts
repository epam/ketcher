export interface CorridorInterval {
  readonly id: string;
  readonly corridorKey: string;
  readonly start: number;
  readonly end: number;
}

export interface CorridorLane {
  readonly corridorKey: string;
  readonly laneIndex: number;
  readonly totalLanes: number;
}

interface NormalizedInterval extends CorridorInterval {
  readonly min: number;
  readonly max: number;
}

/**
 * Assigns corridor lanes to intervals sharing a symbolic corridor.
 * Intervals are processed shortest-span first (shortest-span-innermost);
 * each gets the lowest lane unused by an overlapping assigned interval.
 * Overlap is inclusive: intervals touching at an endpoint conflict.
 */
export function assignCorridorLanes(
  intervals: readonly CorridorInterval[],
): Map<string, CorridorLane> {
  const byCorridor = new Map<string, NormalizedInterval[]>();
  intervals.forEach((interval) => {
    const normalized: NormalizedInterval = {
      ...interval,
      min: Math.min(interval.start, interval.end),
      max: Math.max(interval.start, interval.end),
    };
    const group = byCorridor.get(interval.corridorKey) ?? [];
    group.push(normalized);
    byCorridor.set(interval.corridorKey, group);
  });

  const result = new Map<string, CorridorLane>();

  byCorridor.forEach((group, corridorKey) => {
    const sorted = [...group].sort((a, b) => {
      const spanDifference = a.max - a.min - (b.max - b.min);
      if (spanDifference !== 0) return spanDifference;
      if (a.min !== b.min) return a.min - b.min;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

    const laneById = new Map<string, number>();
    const assigned: NormalizedInterval[] = [];

    sorted.forEach((interval) => {
      const usedLaneIndices = new Set(
        assigned
          .filter(
            (otherInterval) =>
              otherInterval.min <= interval.max &&
              interval.min <= otherInterval.max,
          )
          .map((otherInterval) => laneById.get(otherInterval.id) as number),
      );
      let laneIndex = 0;
      while (usedLaneIndices.has(laneIndex)) {
        laneIndex++;
      }
      laneById.set(interval.id, laneIndex);
      assigned.push(interval);
    });

    // Connected overlap clusters: every member reports the cluster's lane count.
    const totalLanesById = new Map<string, number>();
    const visited = new Set<string>();
    sorted.forEach((interval) => {
      if (visited.has(interval.id)) return;
      const cluster: NormalizedInterval[] = [];
      const stack = [interval];
      visited.add(interval.id);
      while (stack.length > 0) {
        const currentInterval = stack.pop() as NormalizedInterval;
        cluster.push(currentInterval);
        sorted.forEach((otherInterval) => {
          if (visited.has(otherInterval.id)) return;
          if (
            otherInterval.min <= currentInterval.max &&
            currentInterval.min <= otherInterval.max
          ) {
            visited.add(otherInterval.id);
            stack.push(otherInterval);
          }
        });
      }
      const totalLanes =
        Math.max(
          ...cluster.map((member) => laneById.get(member.id) as number),
        ) + 1;
      cluster.forEach((member) => totalLanesById.set(member.id, totalLanes));
    });

    sorted.forEach((interval) => {
      result.set(interval.id, {
        corridorKey,
        laneIndex: laneById.get(interval.id) as number,
        totalLanes: totalLanesById.get(interval.id) as number,
      });
    });
  });

  return result;
}

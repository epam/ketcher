/****************************************************************************
 * Copyright 2026 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import type { RaphaelPaper } from 'raphael';
import type { HalfBond } from 'domain/entities/halfBond';
import { Vec2 } from 'domain/entities/vec2';
import draw from '../draw';
import type { RenderOptions } from '../render.types';

describe.each(['bondSingle', 'bondHaptic'] as const)('%s', (bondType) => {
  it.each([false, true])('draws the bond with snapping %s', (isSnapping) => {
    const element = { attr: vi.fn().mockReturnThis() };
    const paper = { path: vi.fn().mockReturnValue(element) };
    const a = { p: new Vec2(1, 2) } as HalfBond;
    const b = { p: new Vec2(3, 4) } as HalfBond;
    const options = {
      lineattr: { 'stroke-width': 2 },
      bondSnappingStyle: { opacity: 0.5 },
    } as unknown as RenderOptions;

    expect(
      draw[bondType](
        paper as unknown as RaphaelPaper,
        a,
        b,
        options,
        isSnapping,
        '#123456',
      ),
    ).toBe(element);
    expect(paper.path).toHaveBeenCalledOnce();
    expect(element.attr.mock.calls).toEqual([
      [options.lineattr],
      [{ fill: '#123456', stroke: '#123456' }],
      [isSnapping ? options.bondSnappingStyle : {}],
    ]);
  });
});

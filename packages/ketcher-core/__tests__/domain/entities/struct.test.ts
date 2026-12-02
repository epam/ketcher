/****************************************************************************
 * Copyright 2025 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/

import { type Mock, vi } from 'vitest';
import { Bond } from 'domain/entities';
import { getAttachmentPointStereoBond } from 'domain/helpers/getAttachmentPointStereoBond';
import { createChiralPhosphateBetweenMonomers } from '../../helpers/chiralPhosphate';

vi.mock('domain/helpers/getAttachmentPointStereoBond', () => ({
  getAttachmentPointStereoBond: vi.fn(),
}));

describe('applyStereoBondsToExpandedMonomers', () => {
  afterEach(() => {
    (getAttachmentPointStereoBond as Mock).mockReset();
  });

  it('draws the opposite stereo bond on the second attachment point of a chiral phosphate', () => {
    const {
      struct,
      phosphorusId,
      phosphateSGroupId,
      leftNeighborId,
      rightNeighborId,
      getBondToPhosphorus,
    } = createChiralPhosphateBetweenMonomers();

    const phosphateSGroup = struct.sgroups.get(phosphateSGroupId);
    (getAttachmentPointStereoBond as Mock).mockImplementation(
      (sgroup, attachmentPoint) =>
        sgroup === phosphateSGroup &&
        attachmentPoint.attachmentPointNumber === 1
          ? Bond.PATTERN.STEREO.UP
          : null,
    );

    struct.applyStereoBondsToExpandedMonomers();

    const firstAttachmentPointBond = getBondToPhosphorus(leftNeighborId);
    const secondAttachmentPointBond = getBondToPhosphorus(rightNeighborId);

    expect(firstAttachmentPointBond?.stereo).toBe(Bond.PATTERN.STEREO.UP);
    expect(firstAttachmentPointBond?.begin).toBe(phosphorusId);
    expect(secondAttachmentPointBond?.stereo).toBe(Bond.PATTERN.STEREO.DOWN);
    expect(secondAttachmentPointBond?.begin).toBe(phosphorusId);
  });
});

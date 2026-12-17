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

import { act, renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { useSettingsPanelDrag } from '../useSettingsPanelDrag';

describe('settings panel resizing', () => {
  it.each([
    [
      'startResizeTop',
      'pointerup',
      { left: 10, top: 120, width: 200, height: 380 },
    ],
    [
      'startResizeTop',
      'pointercancel',
      { left: 10, top: 120, width: 200, height: 380 },
    ],
    [
      'startResizeBottom',
      'pointerup',
      { left: 10, top: 100, width: 200, height: 420 },
    ],
    [
      'startResizeBottom',
      'pointercancel',
      { left: 10, top: 100, width: 200, height: 420 },
    ],
  ] as const)('%s stops on %s', (startResize, endEvent, expected) => {
    const panel = document.createElement('div');
    Object.defineProperties(panel, {
      offsetLeft: { value: 10 },
      offsetTop: { value: 100 },
      offsetWidth: { value: 200 },
      offsetHeight: { value: 400 },
    });
    const { result } = renderHook(() =>
      useSettingsPanelDrag({ panelRef: { current: panel } }),
    );
    const event = {
      button: 0,
      clientY: 100,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    } as unknown as ReactPointerEvent;

    act(() => {
      result.current.setRect({ left: 10, top: 100, width: 200, height: 400 });
      result.current[startResize](event);
    });
    act(() => {
      window.dispatchEvent(new MouseEvent('pointermove', { clientY: 120 }));
    });
    expect(result.current.rect).toEqual(expected);

    act(() => {
      window.dispatchEvent(new Event(endEvent));
      window.dispatchEvent(new MouseEvent('pointermove', { clientY: 150 }));
    });
    expect(result.current.rect).toEqual(expected);
  });
});

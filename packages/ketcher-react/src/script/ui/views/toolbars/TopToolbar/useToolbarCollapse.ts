/****************************************************************************
 * Copyright 2021 EPAM Systems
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

import { useEffect, useRef, useState } from 'react';

type ToolbarWidths = {
  isCollapsed: boolean;
  panelWidth: number;
  /** Width of the group that holds the collapsible controls, as rendered */
  leftWidth: number;
  /** Width of the group that never collapses */
  rightWidth: number;
  /** Width of the left group last measured while expanded */
  expandedLeftWidth: number;
};

/**
 * The toolbar needs the expanded left group next to the right group. While
 * collapsed, the expanded width of the left group is the one remembered from
 * the last expanded render, so collapsing and expanding share one threshold.
 */
export function shouldCollapseToolbar({
  isCollapsed,
  panelWidth,
  leftWidth,
  rightWidth,
  expandedLeftWidth,
}: ToolbarWidths) {
  const neededWidth =
    (isCollapsed ? expandedLeftWidth : leftWidth) + rightWidth;

  return neededWidth > panelWidth;
}

const getWidth = (element: HTMLElement) =>
  element.getBoundingClientRect().width;

/**
 * Collapses the top toolbar when its buttons do not fit, by measuring the
 * rendered toolbar instead of listing its buttons and their sizes (#7159).
 *
 * `buttonsSignature` must change whenever the set of buttons in the left
 * group changes: the toolbar is then rendered expanded once, so the new
 * expanded width can be measured.
 */
export function useToolbarCollapse(buttonsSignature: string) {
  const panelRef = useRef<HTMLDivElement>(null);
  const leftGroupRef = useRef<HTMLDivElement>(null);
  const rightGroupRef = useRef<HTMLDivElement>(null);
  // Set before the first collapse: the toolbar only collapses for a buttons
  // signature after measuring it expanded
  const expandedLeftWidthRef = useRef(0);
  const [collapsedFor, setCollapsedFor] = useState<string | null>(null);

  const isCollapsed = collapsedFor === buttonsSignature;

  useEffect(() => {
    const panel = panelRef.current;
    const leftGroup = leftGroupRef.current;
    const rightGroup = rightGroupRef.current;

    if (
      typeof ResizeObserver === 'undefined' ||
      !panel ||
      !leftGroup ||
      !rightGroup
    ) {
      return;
    }

    const measure = () => {
      const leftWidth = getWidth(leftGroup);

      if (!isCollapsed) {
        expandedLeftWidthRef.current = leftWidth;
      }

      const shouldCollapse = shouldCollapseToolbar({
        isCollapsed,
        panelWidth: getWidth(panel),
        leftWidth,
        rightWidth: getWidth(rightGroup),
        expandedLeftWidth: expandedLeftWidthRef.current,
      });

      setCollapsedFor(shouldCollapse ? buttonsSignature : null);
    };

    const observer = new ResizeObserver(measure);
    [panel, leftGroup, rightGroup].forEach((element) =>
      observer.observe(element),
    );

    return () => observer.disconnect();
  }, [buttonsSignature, isCollapsed]);

  return { panelRef, leftGroupRef, rightGroupRef, isCollapsed };
}

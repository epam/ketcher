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
import type { ToolConstructorInterface } from './Tool';
import { MonomerTool } from 'application/editor/tools/Monomer';
import { RnaPresetTool } from 'application/editor/tools/RnaPreset';
import { SelectRectangle } from 'application/editor/tools/select/SelectRectangle';
import { PolymerBond } from 'application/editor/tools/Bond';
import { EraserTool } from 'application/editor/tools/Erase';
import { ClearTool } from 'application/editor/tools/Clear';
import { HandTool } from 'application/editor/tools/Hand';
import { ToolName } from 'application/editor/tools/types';
import { SelectLasso } from 'application/editor/tools/select/SelectLasso';
import { SelectFragment } from 'application/editor/tools/select/SelectFragment';
import { SimpleObjectTool } from 'application/editor/tools/SimpleObject';
import { ImageTool } from 'application/editor/tools/Image';
import { TextTool } from 'application/editor/tools/Text';
import { PasteTool } from 'application/editor/tools/Paste';

export const toolsMap: Record<ToolName, ToolConstructorInterface> = {
  [ToolName.monomer]: MonomerTool,
  [ToolName.preset]: RnaPresetTool,
  [ToolName.selectRectangle]: SelectRectangle,
  [ToolName.selectLasso]: SelectLasso,
  [ToolName.selectStructure]: SelectFragment,
  [ToolName.bondSingle]: PolymerBond,
  [ToolName.bondHydrogen]: PolymerBond,
  [ToolName.erase]: EraserTool,
  [ToolName.clear]: ClearTool,
  [ToolName.hand]: HandTool,
  [ToolName.shapeEllipse]: SimpleObjectTool,
  [ToolName.shapeRectangle]: SimpleObjectTool,
  [ToolName.shapeLine]: SimpleObjectTool,
  [ToolName.image]: ImageTool,
  [ToolName.text]: TextTool,
  [ToolName.paste]: PasteTool,
};

export * from './Tool';
export * from './Zoom';
export * from './select';
export * from './rnaPresetConnections';

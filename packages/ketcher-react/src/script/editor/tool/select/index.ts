import type { Tool, ToolConstructorInterface } from '../Tool';
import type { Editor } from '../../Editor';
import { SelectViewOnlyTool } from './selectViewOnly';
import type { SelectMode } from './select.types';
import { StereoLabelSelectTool } from './stereoLabelSelectTool';

export * from './select.helpers';

function createSelectTool(editor: Editor, mode: SelectMode): Tool {
  const isViewOnlyMode = editor.render.options.viewOnlyMode === true;
  return isViewOnlyMode
    ? new SelectViewOnlyTool(editor, mode)
    : new StereoLabelSelectTool(editor, mode);
}

// Cast to ToolConstructorInterface to maintain compatibility with toolsMap.
// This is safe because in JavaScript, when a function called with 'new' returns
// an object, that object becomes the result (rather than 'this'). Since
// createSelectTool always returns a Tool instance, it works correctly as a constructor.
export const SelectCommonTool =
  createSelectTool as unknown as ToolConstructorInterface;

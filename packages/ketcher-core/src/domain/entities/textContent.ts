/**
 * The stored format of `Text.content`: a JSON string of a Lexical editor state.
 * ketcher-core does not depend on the Lexical library, it only owns these shapes.
 */

export interface SerializedTextNode {
  detail?: number;
  format: number;
  mode?: string;
  style: string;
  text: string;
  type: string;
  version?: number;
  font?: string;
}

export interface SerializedParagraphNode {
  children: Array<SerializedTextNode | { type: string }>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
  textFormat?: number;
  textStyle?: string;
}

export interface SerializedRootNode {
  children: Array<SerializedParagraphNode>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
}

export interface SerializedEditorState {
  root: SerializedRootNode;
}

export const BOLD_FLAG = 1;
export const ITALIC_FLAG = 2;
export const SUBSCRIPT_FLAG = 32;
export const SUPERSCRIPT_FLAG = 64;

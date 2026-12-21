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

import {
  ChemicalMimeType,
  KetcherLogger,
  KetSerializer,
  type Struct,
  type CheckResult,
  type LayoutResult,
} from 'ketcher-core';
import { appUpdate } from '../options/actions';
import { setStruct } from '../options';
import { omit, without } from 'lodash/fp';

import { checkErrors } from '../modal/form';
import { indigoVerification } from '../request';
import { load } from '../shared';

import type { AppDispatch } from '../hooks';
import type {
  AppThunk,
  AutomapRequest,
  KetcherCheckErrors,
  ServerTransformMethod,
  StoreState,
} from '../store.types';
import type { CheckOption, ServerSettings } from '../options/types';
import type Editor from 'src/script/editor';
import type { Selection } from 'src/script/editor/Editor';
import type { Api } from 'src/script/api';

export function checkServer() {
  return (dispatch: AppDispatch, getState: () => StoreState) => {
    const { editor, server } = getState();

    void (async () => {
      let res;
      try {
        res = await server;
      } catch (e: unknown) {
        editor?.errorHandler?.(String(e));
        return;
      }
      return dispatch(
        appUpdate({
          indigoVersion: res?.indigoVersion,
          imagoVersions: res?.imagoVersions,
          server: res?.isAvailable,
        }),
      );
    })();
  };
}

export function recognize(file: File | null, version: string) {
  return (dispatch: AppDispatch, getState: () => StoreState) => {
    const { server, editor } = getState();
    const rec = server.recognize;

    const process = (async () => {
      let res;
      try {
        res = await rec(file as Blob, version);
      } catch (e) {
        dispatch(setStruct(null));
        editor?.errorHandler?.(String(e));
        return;
      }
      dispatch(setStruct(res.struct));
    })();
    dispatch(setStruct(process));
  };
}

function ketcherCheck(struct: Struct, checkParams: CheckOption[]) {
  const errors: KetcherCheckErrors = {};

  if (checkParams.includes('chiral_flag')) {
    const isAbs = [...struct.frags.values()].some(
      (fr) => (fr?.enhancedStereoFlag as string | undefined) === 'abs',
    );
    if (isAbs) errors.chiral_flag = 'Chiral flag is present on the canvas';
  }

  if (checkParams.includes('valence')) {
    let badVal = 0;
    struct.atoms.forEach((atom) => {
      if (atom.badConn) {
        badVal++;
      }
    });
    if (badVal > 0) {
      errors.valence = `Structure contains ${badVal} atom${
        badVal === 1 ? '' : 's'
      } with bad valence`;
    }
  }

  return errors;
}

export function check(optsTypes: CheckOption[]): AppThunk<Promise<void>> {
  return async (dispatch: AppDispatch, getState: () => StoreState) => {
    const { editor, server } = getState();
    const struct = editor.struct();

    // recalculate implicit hydrogens before validation
    // because for atoms in collapsed sgroups it can be not calculated
    struct.setImplicitHydrogen(undefined, true);

    const ketcherErrors = ketcherCheck(struct, optsTypes);

    const options = getState().options.getServerSettings();
    options.data = { types: without(['valence', 'chiral_flag'], optsTypes) };

    try {
      const res = await serverCall<CheckResult>(
        editor,
        server,
        'check',
        options,
      );
      Object.assign(res, ketcherErrors); // merge Indigo check with Ketcher check
      dispatch(checkErrors(res));
    } catch (e) {
      KetcherLogger.error('index.js::check', e);
      editor?.errorHandler?.(String(e));
    }
  };
}

export function automap(res: AutomapRequest) {
  return serverTransform('automap', res);
}

export function analyse(): AppThunk {
  return async (dispatch, getState) => {
    // reset values to initial state
    dispatch({
      type: 'ANALYSE_LOADING',
    });
    const { editor, server, options } = getState();
    const serverSettings = options.getServerSettings();
    serverSettings.data = {
      properties: [
        'molecular-weight',
        'most-abundant-mass',
        'monoisotopic-mass',
        'gross',
        'mass-composition',
      ],
    };

    try {
      const values = await serverCall(
        editor,
        server,
        'calculate',
        serverSettings,
      );
      await dispatch({
        type: 'CHANGE_ANALYSE',
        data: { values },
      });
    } catch (e) {
      KetcherLogger.error('index.js::analyse', e);
      editor?.errorHandler?.(String(e));
    }
  };
}

export function serverTransform(
  method: ServerTransformMethod,
  data: Record<string, unknown> = {},
  struct?: Struct,
) {
  return (dispatch: AppDispatch, getState: () => StoreState): void => {
    const state = getState();
    const opts = state.options.getServerSettings();

    opts.data = data;
    dispatch(indigoVerification(true));

    void (async () => {
      try {
        const res = await serverCall<LayoutResult>(
          state.editor,
          state.server,
          method,
          opts,
          struct,
        );
        const loadedStruct = new KetSerializer().deserialize(res.struct);

        await dispatch(
          load(loadedStruct, {
            preserveViewport:
              method === 'aromatize' || method === 'dearomatize',
            reactionRelayout: method === 'clean',
            method,
          }),
        );
      } catch (e) {
        KetcherLogger.error('index.js::serverTransform', e);
        state.editor?.errorHandler?.(String(e));
      } finally {
        dispatch(indigoVerification(false));
      }
    })();
    // TODO: notification
  };
}

/*
  Indigo doesn't perform layout for enhancedFlags and just preserves their positions
  That results in structure being aligned and moved, but flags left as is.
*/
function resetStereoFlagsPosition(struct: Struct): void {
  struct.frags.forEach((fragment) => {
    if (fragment) {
      fragment.stereoFlagPosition = undefined;
    }
  });
}

export const hasOnlyBondsSelected = (selection?: Selection | null) =>
  Boolean(selection?.bonds?.length) && !selection?.atoms?.length;

// TODO: serverCall function should not be exported
export async function serverCall<T>(
  editor: Editor,
  server: Api,
  method: ServerTransformMethod,
  options: ServerSettings,
  struct?: Struct,
): Promise<T> {
  // Clean Up and Calculated Values work on the selected part of the structure,
  // so when only bonds are selected, their atoms are sent along with them.
  // Other methods get the selection as it is: hydrogens, for example, are
  // toggled for selected atoms only.
  const currentSelection = editor.selection();
  const isSelectedPartUsed = method === 'clean' || method === 'calculate';
  const selection =
    isSelectedPartUsed && hasOnlyBondsSelected(currentSelection)
      ? editor.explicitSelected()
      : currentSelection;

  let selectedAtoms: number[] = [];
  let selectedBonds: number[] = [];

  const aidMap = new Map<number, number>();
  const bidMap = new Map<number, number>();

  const currentStruct = (struct || editor.struct()).clone(
    null,
    null,
    false,
    aidMap,
    null,
    null,
    null,
    null,
    null,
    bidMap,
  );

  if (selection) {
    selectedAtoms = (selection.atoms ?? [])
      .map((aid) => aidMap.get(aid))
      .filter((aid): aid is number => aid !== undefined);

    selectedBonds = (selection.bonds ?? [])
      .map((bid) => bidMap.get(bid))
      .filter((bid): bid is number => bid !== undefined);
  }

  if (method === 'layout') {
    resetStereoFlagsPosition(currentStruct);
  }

  const ketSerializer = new KetSerializer();

  const serializedStruct = ketSerializer.serialize(currentStruct, undefined, {
    ...selection,
    atoms: selectedAtoms,
    bonds: selectedBonds,
  });

  const call = server[method] as unknown as (
    data: { struct: string; [key: string]: unknown },
    options?: Record<string, unknown>,
  ) => Promise<T>;

  const request: { struct: string; [key: string]: unknown } = {
    struct: serializedStruct,
    ...(method === 'calculate' || method === 'check'
      ? {}
      : { output_format: ChemicalMimeType.KET }),
    ...(selectedAtoms.length > 0 ? { selected: selectedAtoms } : {}),
    ...options.data,
  };

  await server;
  return call(request, omit('data', options));
}

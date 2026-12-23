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

import Form, { SelectOneOf } from '../../component/form/form/form';
import { connect } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { sgroupMap as schemes } from '../../data/schema/struct-schema';
import { Dialog, type DialogParams } from '../../views/components';
import SDataFieldset from './SDataFieldset';
import classes from './sgroup.module.less';
import SGroupFieldset from './SGroupFieldset';
import { useMemo } from 'react';
import { SGroup } from 'ketcher-core';

interface SgroupFormResult {
  type: string;
  context?: string;
  fieldName?: string;
  fieldValue?: string | string[];
  radiobuttons?: string;
  [key: string]: unknown;
}

interface SgroupFormState {
  errors: Record<string, unknown>;
  valid: boolean;
  result: SgroupFormResult;
}

interface SgroupOwnProps extends DialogParams {
  type?: string;
  selectedSruCount?: number;
  /** Order suggested for a new component; absent when there is none. */
  nextComponentOrder?: number | null;
  [key: string]: unknown;
}

interface SgroupProps extends SgroupOwnProps {
  formState: SgroupFormState;
}

function Sgroup({ formState, ...props }: Readonly<SgroupProps>) {
  const { result, valid } = formState;
  const { t } = useTranslation(['common', 'dialogs']);

  const type = result.type;
  const availableSchemes = schemes;
  const { nextComponentOrder } = props;

  // The suggested order is the default of the field, so it is filled in when
  // the user selects Component and can be changed or cleared afterwards.
  const schema = useMemo(() => {
    const typeSchema = schemes[type];
    if (type !== SGroup.TYPES.COM || !nextComponentOrder) {
      return typeSchema;
    }

    return {
      ...typeSchema,
      properties: {
        ...typeSchema.properties,
        componentOrder: {
          ...typeSchema.properties.componentOrder,
          default: nextComponentOrder,
        },
      },
    };
  }, [type, nextComponentOrder]);

  const serialize = useMemo(
    () =>
      type === 'DAT' && result.context && result.fieldName && result.fieldValue
        ? {
            context: result.context.trim(),
            fieldName: result.fieldName.trim(),
            fieldValue:
              typeof result.fieldValue === 'string'
                ? result.fieldValue.trim()
                : result.fieldValue,
          }
        : {},
    [result.context, result.fieldName, result.fieldValue, type],
  );

  return (
    <Dialog
      title={t('dialogs:toolbox.sgroupDialog.dialogTitle')}
      className={classes.sgroup}
      result={() => result}
      valid={() => valid}
      buttons={['Cancel', 'OK']}
      buttonsNameMap={{ OK: t('common:button.apply') }}
      withDivider={true}
      params={props}
    >
      <Form
        schema={schema}
        init={props}
        result={formState.result}
        errors={formState.errors as Record<string, string>}
        serialize={serialize as Record<string, string> | undefined}
      >
        <SelectOneOf
          name="type"
          schema={availableSchemes}
          data-testid="s-group-type"
          {...({ title: t('dialogs:toolbox.sgroupDialog.typeLabel') } as Record<
            string,
            unknown
          >)}
        />

        {type === 'DAT' ? (
          <SDataFieldset
            formState={
              formState as unknown as Parameters<
                typeof SDataFieldset
              >[0]['formState']
            }
          />
        ) : (
          <SGroupFieldset
            formState={{
              ...formState,
              errors: formState.errors as Record<string, string>,
            }}
          />
        )}
      </Form>
    </Dialog>
  );
}

export default connect((store: { modal: { form: SgroupFormState } }) => ({
  formState: store.modal.form,
}))(Sgroup);

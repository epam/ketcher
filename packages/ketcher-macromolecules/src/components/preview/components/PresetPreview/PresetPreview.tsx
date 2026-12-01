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
  PresetMonomerRow,
  PresetMonomerLabel,
  PresetMonomerName,
  PresetIcon,
  PresetContainer,
  PresetName,
  PhosphatePositionIcon,
  PhosphatePositionIconWrapper,
} from './PresetPreview.styles';
import styled from '@emotion/styled';
import { useTranslation } from 'react-i18next';
import { selectShowPreview } from 'state/common';
import { IconName } from 'ketcher-react';
import { KetMonomerClass, MonomerItemType } from 'ketcher-core';
import useIDTAliasesTextForPreset from '../../hooks/useIDTAliasesTextForPreset';
import MonomerPreviewProperties from '../MonomerPreviewProperties/MonomerPreviewProperties';
import { useAppSelector } from 'hooks';
import { PresetPreviewState } from 'state';

const getIconNameForMonomer = (monomer: MonomerItemType): IconName => {
  switch (monomer.props.MonomerClass) {
    case KetMonomerClass.Sugar: {
      return 'sugar';
    }
    case KetMonomerClass.Base: {
      return 'base';
    }
    case KetMonomerClass.Phosphate: {
      return 'phosphate';
    }
    default: {
      return 'chem';
    }
  }
};

const PHOSPHATE_INDEX = 2;

interface Props {
  className?: string;
}

const PresetPreview = ({ className }: Props) => {
  const { t } = useTranslation('macromolecules');
  const preview = useAppSelector(selectShowPreview) as PresetPreviewState;

  const { monomers, name, position, idtAliases, aliasAxoLabs } = preview;

  const [, baseMonomer] = monomers;
  const presetName = name ?? baseMonomer?.props.Name;
  const axoLabsText =
    aliasAxoLabs ??
    (name == null ? baseMonomer?.props.aliasAxoLabs : undefined);

  const idtAliasesText = useIDTAliasesTextForPreset({
    presetName,
    position,
    idtAliases,
  });

  const isMonomerPreviewPropertiesVisible = idtAliasesText || axoLabsText;
  // Resolve the phosphate-position icon (matches the icon used in the RNA
  // Builder's phosphate position selector). `left` => 5'-end (icon with the
  // colored phosphate on the left), `right` => 3'-end.
  let phosphatePositionIconName: IconName | undefined;
  if (preview.phosphatePosition === 'left') {
    phosphatePositionIconName = 'preset-left-phosphate';
  } else {
    phosphatePositionIconName =
      preview.phosphatePosition === 'right'
        ? 'preset-right-phosphate'
        : undefined;
  }

  let phosphatePositionTooltip: string | undefined;
  if (preview.phosphatePosition === 'left') {
    phosphatePositionTooltip = t('preview.phosphateOnLeft');
  } else {
    phosphatePositionTooltip =
      preview.phosphatePosition === 'right'
        ? t('preview.phosphateOnRight')
        : undefined;
  }
  const getMonomerNameText = (monomer: MonomerItemType) =>
    `(${monomer.props.Name})`;

  return (
    <PresetContainer
      className={className}
      style={{ alignItems: 'flex-start' }}
      data-testid="polymer-library-preview"
      data-idtaliases={idtAliasesText ?? undefined}
      data-axolabs={axoLabsText ?? undefined}
    >
      <PresetName data-testid="preview-tooltip-title">{presetName}</PresetName>
      {monomers.map((monomer, index) =>
        monomer ? (
          <PresetMonomerRow key={monomer.props.id ?? index}>
            <PresetIcon name={getIconNameForMonomer(monomer)} />
            <PresetMonomerLabel>{monomer.label}</PresetMonomerLabel>
            <PresetMonomerName>{getMonomerNameText(monomer)}</PresetMonomerName>
            {index === PHOSPHATE_INDEX && phosphatePositionIconName && (
              <PhosphatePositionIconWrapper
                title={phosphatePositionTooltip}
                data-testid="preset-preview-phosphate-position-icon"
                data-phosphate-position={preview.phosphatePosition}
              >
                <PhosphatePositionIcon name={phosphatePositionIconName} />
              </PhosphatePositionIconWrapper>
            )}
          </PresetMonomerRow>
        ) : undefined,
      )}
      {isMonomerPreviewPropertiesVisible && (
        <MonomerPreviewProperties
          preset
          idtAliasesText={idtAliasesText ?? undefined}
          axoLabsText={axoLabsText}
        />
      )}
    </PresetContainer>
  );
};

const PresetStyledPreview = styled(PresetPreview)``;

export default PresetStyledPreview;

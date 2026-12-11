import { type CSSProperties, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Container,
  Content,
  ContentLine,
  Header,
  RatioBar,
} from './AmbiguousMonomerPreview.styles';
import type { AmbiguousMonomerPreviewState } from './types';

interface Props {
  className?: string;
  preview: AmbiguousMonomerPreviewState;
  style?: CSSProperties;
}

const AmbiguousMonomerPreview = ({ className, preview, style }: Props) => {
  const { t } = useTranslation('components');
  const { monomer, presetMonomers } = preview;

  const isAlternatives = monomer.subtype === 'alternatives';
  const header = isAlternatives
    ? t('ambiguousMonomerPreview.alternatives')
    : t('ambiguousMonomerPreview.mixed');
  const aminoAcidFallback =
    monomer.label === 'X'
      ? t('ambiguousMonomerPreview.anyAminoAcid')
      : undefined;
  const baseFallback =
    monomer.label === 'N' ? t('ambiguousMonomerPreview.anyBase') : undefined;
  const fallback = aminoAcidFallback ?? baseFallback;

  const { monomers, options } = monomer;

  const previewData: { monomerName: string; ratio?: number }[] = useMemo(() => {
    if (fallback) {
      return [];
    }

    return monomers.map((monomer) => {
      const option = options.find(
        (option) => option.templateId === monomer.monomerItem.props.id,
      );

      let monomerName: string;
      if (presetMonomers) {
        const [sugar, , phosphate] = presetMonomers;
        const sugarName = sugar?.label ?? '';
        const phosphateName = phosphate?.label ?? '';
        monomerName = `${sugarName}(${monomer.label})${phosphateName}`;
      } else {
        monomerName = monomer.monomerItem.props.Name;
      }

      return {
        monomerName,
        ratio: option?.ratio,
      };
    });
  }, [fallback, monomers, presetMonomers, options]);

  const preparedPreviewData = useMemo(() => {
    const sortedData = [...previewData];
    if (isAlternatives) {
      sortedData.sort((a, b) => {
        return a.monomerName.localeCompare(b.monomerName);
      });
    } else {
      const overallRatio = sortedData.reduce(
        (acc, item) => acc + (item.ratio ?? 1),
        0,
      );

      sortedData.forEach((entry) => {
        entry.ratio = Math.round(((entry.ratio ?? 1) / overallRatio) * 100);
      });

      sortedData.sort((a, b) => {
        const ratioDiff = (b.ratio ?? 0) - (a.ratio ?? 0);
        return ratioDiff === 0
          ? a.monomerName.localeCompare(b.monomerName)
          : ratioDiff;
      });
    }

    return sortedData.slice(0, 5);
  }, [previewData, isAlternatives]);

  return (
    <Container
      style={style}
      className={className}
      data-testid="polymer-library-preview"
    >
      <Header data-testid="preview-tooltip-title">{header}</Header>
      <Content>
        {fallback ??
          preparedPreviewData.map((entry) => (
            <ContentLine key={entry.monomerName}>
              {entry.ratio && (
                <RatioBar ratio={entry.ratio}>{entry.ratio}%</RatioBar>
              )}
              {entry.monomerName}
            </ContentLine>
          ))}
      </Content>
    </Container>
  );
};

export { AmbiguousMonomerPreview };

import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getChainWeight,
  getUnitCount,
  type PolymerChain,
  type PolymerPart,
} from 'ketcher-core';
import classes from './PolymerValues.module.less';

const DEFAULT_COUNT = 10;
const PREFIX = 'dialogs:process.analyse.polymer';

interface Props {
  chains: PolymerChain[];
  decimalPlaces: number;
}

interface NumberFieldProps {
  value: string;
  label: string;
  testId: string;
  onChange: (value: string) => void;
}

function NumberField({
  value,
  label,
  testId,
  onChange,
}: Readonly<NumberFieldProps>) {
  return (
    <input
      type="number"
      min={0}
      step="any"
      value={value}
      aria-label={label}
      data-testid={testId}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

/** The n that is drawn, if it is a number. */
function getDrawnCount(label: string): string {
  const count = Number(label);
  return String(count > 0 ? count : DEFAULT_COUNT);
}

function ChainValues({
  chain,
  decimalPlaces,
}: Readonly<{ chain: PolymerChain; decimalPlaces: number }>) {
  const { t } = useTranslation(['dialogs']);
  const [counts, setCounts] = useState(() =>
    chain.units.map(({ label }) => getDrawnCount(label)),
  );
  // What is typed as a weight, until a number of units is typed again
  const [typedWeight, setTypedWeight] = useState<string | null>(null);

  const showPart = ({ formula, weight }: PolymerPart) =>
    `${formula}, ${weight.toFixed(decimalPlaces)}`;
  const getEnds = () => {
    if (chain.ends.weight === 0) {
      return chain.isOpen ? '*' : t(`${PREFIX}.notDrawn`);
    }
    return showPart(chain.ends) + (chain.isOpen ? ' + *' : '');
  };

  const weight = getChainWeight(
    chain,
    counts.map((count) => Math.max(Number(count), 0)),
  ).toFixed(decimalPlaces);
  const weightTitle = t(`${PREFIX}.chainWeight`);

  const changeCount = (index: number, value: string) => {
    setCounts(counts.with(index, value));
    setTypedWeight(null);
  };
  const changeWeight = (value: string) => {
    setTypedWeight(value);
    const count = getUnitCount(chain, Number(value));
    // None fits a weight that is less than that of the end groups.
    setCounts([count === null ? '' : String(Number(count.toFixed(2)))]);
  };
  const renderWeight = () => {
    if (chain.isUnknown) {
      return <span>{t(`${PREFIX}.unknownWeight`)}</span>;
    }
    if (chain.units.length > 1) {
      return <span data-testid="chain-weight">{weight}</span>;
    }
    return (
      <NumberField
        value={typedWeight ?? weight}
        label={weightTitle}
        testId="chain-weight"
        onChange={changeWeight}
      />
    );
  };

  return (
    <div className={classes.chain} data-testid="polymer-chain">
      <span>{t(`${PREFIX}.endGroups`)}:</span>
      <span data-testid="end-groups">{getEnds()}</span>
      {chain.units.map((unit, index) => {
        const countTitle = `${t(`${PREFIX}.unitCount`)} (${unit.label})`;
        return (
          <Fragment key={unit.sgroupId}>
            <span>{`${t(`${PREFIX}.unit`)} (${unit.label})`}:</span>
            <span data-testid="repeating-unit">{showPart(unit)}</span>
            <span>{countTitle}:</span>
            <NumberField
              value={counts[index]}
              label={countTitle}
              testId="unit-count"
              onChange={(value) => changeCount(index, value)}
            />
          </Fragment>
        );
      })}
      <span>{weightTitle}:</span>
      {renderWeight()}
    </div>
  );
}

/** Polymers: end groups, units, and what a chain weighs with n of them. */
function PolymerValues({ chains, decimalPlaces }: Readonly<Props>) {
  return (
    <>
      {chains.map((chain) => (
        <ChainValues
          key={chain.units[0].sgroupId}
          chain={chain}
          decimalPlaces={decimalPlaces}
        />
      ))}
    </>
  );
}

export default PolymerValues;

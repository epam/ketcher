import { IndigoProvider } from 'ketcher-react';
import {
  KetcherLogger,
  KetSerializer,
  notifyRequestCompleted,
  Struct,
  StructService,
} from 'ketcher-core';
import {
  molarMeasurementUnitToNumber,
  selectEditor,
  selectOligonucleotidesMeasurementUnit,
  selectOligonucleotidesValue,
  selectUnipositiveIonsMeasurementUnit,
  selectUnipositiveIonsValue,
  setMacromoleculesProperties,
} from 'state/common';
import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './stateHooks';

export const useRecalculateMacromoleculeProperties = () => {
  const dispatch = useAppDispatch();
  const editor = useAppSelector(selectEditor);
  const unipositiveIonsMeasurementUnit = useAppSelector(
    selectUnipositiveIonsMeasurementUnit,
  );
  const oligonucleotidesMeasurementUnit = useAppSelector(
    selectOligonucleotidesMeasurementUnit,
  );
  const unipositiveIonsValue = useAppSelector(selectUnipositiveIonsValue);
  const oligonucleotidesValue = useAppSelector(selectOligonucleotidesValue);

  return useCallback(
    async (shouldSkip?: boolean) => {
      if (!editor || shouldSkip) {
        return;
      }

      const indigo = IndigoProvider.getIndigo() as StructService;
      const ketSerializer = new KetSerializer();

      if (
        !editor.drawingEntitiesManager.canCalculateMacromoleculeProperties()
      ) {
        dispatch(setMacromoleculesProperties(undefined));

        return;
      }

      const serializedKet = ketSerializer.serialize(
        new Struct(),
        editor.drawingEntitiesManager,
        undefined,
        false,
        true,
      );
      const calculateMacromoleculePropertiesResponse =
        await indigo.calculateMacromoleculeProperties(
          {
            struct: serializedKet,
          },
          {
            upc:
              unipositiveIonsValue /
              molarMeasurementUnitToNumber[unipositiveIonsMeasurementUnit],
            nac:
              oligonucleotidesValue /
              molarMeasurementUnitToNumber[oligonucleotidesMeasurementUnit],
          },
        );

      try {
        const macromoleculeProperties =
          calculateMacromoleculePropertiesResponse.properties &&
          JSON.parse(calculateMacromoleculePropertiesResponse.properties);

        notifyRequestCompleted();
        dispatch(setMacromoleculesProperties(macromoleculeProperties));
      } catch (error) {
        KetcherLogger.error(
          'Error during parsing macromolecule properties: ',
          error,
        );

        dispatch(setMacromoleculesProperties(undefined));
      }
    },
    [
      dispatch,
      editor,
      oligonucleotidesMeasurementUnit,
      oligonucleotidesValue,
      unipositiveIonsMeasurementUnit,
      unipositiveIonsValue,
    ],
  );
};

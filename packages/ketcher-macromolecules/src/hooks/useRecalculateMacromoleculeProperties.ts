import { IndigoProvider } from 'ketcher-react';
import {
  ChainsCollection,
  Chain,
  getAllConnectedMonomersRecursively,
  ketcherProvider,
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
      const selectionDrawingEntitiesManager =
        editor.drawingEntitiesManager.filterSelection();
      const ketSerializer = new KetSerializer();
      const hasNoSelection =
        !selectionDrawingEntitiesManager.hasDrawingEntities;
      const drawingEntitiesManagerToCalculateProperties =
        selectionDrawingEntitiesManager.hasDrawingEntities
          ? selectionDrawingEntitiesManager
          : editor.drawingEntitiesManager;
      const chainsCollection = ChainsCollection.fromMonomers([
        ...drawingEntitiesManagerToCalculateProperties.monomers.values(),
      ]);
      const firstMonomer = chainsCollection.firstNode?.monomer;
      const allowedMonomers = new Set(
        drawingEntitiesManagerToCalculateProperties.monomers.values(),
      );
      const areAllMonomersConnectedByCovalentOrHydrogenBonds =
        !firstMonomer ||
        chainsCollection.chains.reduce(
          (acc: number, chain: Chain) => acc + chain.monomers.length,
          0,
        ) <=
          getAllConnectedMonomersRecursively(firstMonomer, allowedMonomers)
            .length;

      const hasNoChainsButMultipleFragments =
        chainsCollection.chains.length === 0 &&
        [
          ...drawingEntitiesManagerToCalculateProperties.monomers.values(),
        ].filter((monomer) => monomer.monomerItem.props.isMicromoleculeFragment)
          .length > 1;

      if (
        !areAllMonomersConnectedByCovalentOrHydrogenBonds ||
        !drawingEntitiesManagerToCalculateProperties.hasDrawingEntities ||
        (hasNoSelection && hasNoChainsButMultipleFragments)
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
      const settings = ketcherProvider
        .getKetcher(editor.ketcherId)
        .settingsService?.getSettings();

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
            'ignore-stereochemistry-errors':
              settings?.['ignore-stereochemistry-errors'],
            'mass-skip-error-on-pseudoatoms':
              settings?.['mass-skip-error-on-pseudoatoms'],
            'gross-formula-add-rsites': settings?.['gross-formula-add-rsites'],
            'gross-formula-add-isotopes':
              settings?.['gross-formula-add-isotopes'],
            'valence-mode': settings?.['valence-mode'],
            'aromatize-skip-superatoms':
              settings?.['aromatize-skip-superatoms'],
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

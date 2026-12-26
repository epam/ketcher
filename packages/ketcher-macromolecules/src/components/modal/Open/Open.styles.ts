import styled from '@emotion/styled';
import { MODAL_STATES, MODAL_STATES_VALUES } from './openModalStates';
import { ActionButton } from 'components/shared/actionButton';

interface OpenFileWrapperProps {
  currentState: MODAL_STATES_VALUES;
}

export const OpenFileWrapper = styled.div<OpenFileWrapperProps>`
  position: relative;
  padding: ${({ currentState }) =>
    currentState === MODAL_STATES.openOptions ? '10px 12px' : '0'};
`;

// Shown below the option cards while the chosen file is read, so the cards
// stay visible, as in the Molecules Open dialog. The spacing matches it:
// 30px above the circles (the cards' 20px margin plus LoadingCircles' 10px
// margin-top) and 12px below them (2px here plus OpenFileWrapper's 10px).
export const ReadingFileSpinner = styled.div`
  display: flex;
  justify-content: center;
  padding-bottom: 2px;
`;

export const CancelButton = styled(ActionButton)`
  margin-inline-end: auto;
`;

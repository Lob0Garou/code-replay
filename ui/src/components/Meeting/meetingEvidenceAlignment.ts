export type MeetingEvidenceAlignmentState = {
  selectionKey: string | null;
  aligned: boolean;
};

export type MeetingEvidenceAlignmentInput = {
  open: boolean;
  selectedEvidenceKey: string | null;
  targetResolved: boolean;
  displayedStepMatchesSelected: boolean;
  displayedFileMatchesSelected: boolean;
};

export type MeetingEvidenceAlignmentResult = {
  nextState: MeetingEvidenceAlignmentState;
  evidenceAlignmentPending: boolean;
  showCodeViewer: boolean;
};

export const INITIAL_MEETING_EVIDENCE_ALIGNMENT: MeetingEvidenceAlignmentState = {
  selectionKey: null,
  aligned: false,
};

export function resolveMeetingEvidenceAlignment(
  state: MeetingEvidenceAlignmentState,
  input: MeetingEvidenceAlignmentInput,
): MeetingEvidenceAlignmentResult {
  const selectionKey = input.open ? input.selectedEvidenceKey : null;

  if (!selectionKey) {
    return {
      nextState: INITIAL_MEETING_EVIDENCE_ALIGNMENT,
      evidenceAlignmentPending: false,
      showCodeViewer: false,
    };
  }

  const selectionChanged = state.selectionKey !== selectionKey;
  const displayingCuratedReference =
    input.targetResolved &&
    input.displayedStepMatchesSelected &&
    input.displayedFileMatchesSelected;
  const aligned = displayingCuratedReference || (!selectionChanged && state.aligned);
  const showCodeViewer =
    input.targetResolved && input.displayedStepMatchesSelected && aligned;

  return {
    nextState: { selectionKey, aligned },
    evidenceAlignmentPending: input.targetResolved && !showCodeViewer,
    showCodeViewer,
  };
}

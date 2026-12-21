import { BoardImportJobResponse, BoardImportNoteResponse, BoardImportNoteType } from "@api-board-import";

// The board has no content of a card for these notes.
const MISSING_CARD_CONTENT_NOTE_TYPES = new Set<BoardImportNoteType>([
	BoardImportNoteType.ELEMENT_LEFT_OUT,
	BoardImportNoteType.CARD_LABEL_LEFT_OUT,
	BoardImportNoteType.TEXT_MEDIA_LEFT_OUT,
]);

// The board has no content for these notes for the board or for a section.
const MISSING_GENERAL_CONTENT_NOTE_TYPES = new Set<BoardImportNoteType>([
	BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT,
	BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT,
	BoardImportNoteType.CONNECTIONS_LEFT_OUT,
]);

export const isBoardImportNoteForMissingCardContent = (note: BoardImportNoteResponse): boolean =>
	MISSING_CARD_CONTENT_NOTE_TYPES.has(note.type);

// For each note that is not for missing content, the board has the content in another form.
export const isBoardImportNoteForMissingContent = (note: BoardImportNoteResponse): boolean =>
	isBoardImportNoteForMissingCardContent(note) || MISSING_GENERAL_CONTENT_NOTE_TYPES.has(note.type);

// The notification and the mark of a board use only the content of cards. The report uses all missing content.
export const hasBoardImportJobMissingCardContent = (job: BoardImportJobResponse): boolean =>
	job.notes.some(isBoardImportNoteForMissingCardContent);

export const hasBoardImportJobNotes = (job: BoardImportJobResponse): boolean => job.notes.length > 0;

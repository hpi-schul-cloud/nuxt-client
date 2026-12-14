import { BoardImportJobResponse, BoardImportNoteResponse, BoardImportNoteType } from "@api-board-import";

// The board has no content of a card for these notes.
const MISSING_CARD_CONTENT_NOTE_TYPES = new Set<BoardImportNoteType>([
	BoardImportNoteType.ELEMENT_LEFT_OUT,
	BoardImportNoteType.CARD_LABEL_LEFT_OUT,
	BoardImportNoteType.TEXT_MEDIA_LEFT_OUT,
]);

export const isBoardImportNoteForMissingCardContent = (note: BoardImportNoteResponse): boolean =>
	MISSING_CARD_CONTENT_NOTE_TYPES.has(note.type);

export const hasBoardImportJobMissingCardContent = (job: BoardImportJobResponse): boolean =>
	job.notes.some(isBoardImportNoteForMissingCardContent);

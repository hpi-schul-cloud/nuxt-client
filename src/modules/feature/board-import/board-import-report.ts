import { BoardImportJobResponse, BoardImportNoteResponse } from "@api-board-import";
import { isBoardImportNoteForMissingContent } from "@data-board-import";
import { mdiMinus, mdiPencilOutline } from "@icons/material";

export enum BoardImportReportResult {
	ADJUSTED = "adjusted",
	MISSING = "missing",
}

export const BOARD_IMPORT_RESULT_ICONS: Record<BoardImportReportResult, string> = {
	[BoardImportReportResult.ADJUSTED]: mdiPencilOutline,
	[BoardImportReportResult.MISSING]: mdiMinus,
};

export interface BoardImportReportRow {
	sectionTitle?: string;
	cardTitle: string;
	result: BoardImportReportResult;
	notes: BoardImportNoteResponse[];
}

export interface BoardImportReport {
	rows: BoardImportReportRow[];
	// The notes for the board or for a section. They are not part of the card counts.
	generalNotes: BoardImportNoteResponse[];
	counts: { complete: number; adjusted: number; missing: number };
	hasMissingContent: boolean;
}

export const getBoardImportNoteResult = (note: BoardImportNoteResponse): BoardImportReportResult =>
	isBoardImportNoteForMissingContent(note) ? BoardImportReportResult.MISSING : BoardImportReportResult.ADJUSTED;

export const getBoardImportReport = (job: BoardImportJobResponse): BoardImportReport => {
	// A note names its card only with the titles, so cards with the same titles in one section are one row.
	const rowsByCard = new Map<string, BoardImportReportRow>();
	const generalNotes: BoardImportNoteResponse[] = [];

	for (const note of job.notes) {
		const { sectionTitle, cardTitle } = note;
		// A note for a card without a title has an empty card title.
		if (cardTitle === undefined) {
			generalNotes.push(note);
			continue;
		}

		const result = getBoardImportNoteResult(note);
		const key = JSON.stringify([sectionTitle, cardTitle]);
		const row = rowsByCard.get(key);
		if (row) {
			row.notes.push(note);
			if (result === BoardImportReportResult.MISSING) {
				row.result = result;
			}
		} else {
			rowsByCard.set(key, { sectionTitle, cardTitle, result, notes: [note] });
		}
	}

	const rows = [...rowsByCard.values()];
	const missing = rows.filter((row) => row.result === BoardImportReportResult.MISSING).length;
	const adjusted = rows.length - missing;
	const total = job.progress?.total ?? rows.length;
	const complete = Math.max(total - rows.length, 0);
	const hasMissingContent = job.notes.some(isBoardImportNoteForMissingContent);

	return { rows, generalNotes, counts: { complete, adjusted, missing }, hasMissingContent };
};

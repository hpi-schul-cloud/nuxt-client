import {
	hasBoardImportJobMissingCardContent,
	hasBoardImportJobNotes,
	isBoardImportNoteForMissingCardContent,
	isBoardImportNoteForMissingContent,
} from "./board-import-note";
import { boardImportJobResponseFactory } from "@@/tests/test-utils";
import { BoardImportNoteType } from "@api-board-import";

describe("board-import-note", () => {
	describe("isBoardImportNoteForMissingCardContent", () => {
		it.each([
			BoardImportNoteType.ELEMENT_LEFT_OUT,
			BoardImportNoteType.CARD_LABEL_LEFT_OUT,
			BoardImportNoteType.TEXT_MEDIA_LEFT_OUT,
		])("should give true for %s", (type) => {
			expect(isBoardImportNoteForMissingCardContent({ type })).toBe(true);
		});

		it.each([
			BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.CONNECTIONS_LEFT_OUT,
			BoardImportNoteType.ELEMENT_SIMPLIFIED,
			BoardImportNoteType.FILE_REPLACED_BY_LINK,
			BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT,
			BoardImportNoteType.TEXT_FORMATTING_LOST,
			BoardImportNoteType.HIDDEN_CONTENT_VISIBLE,
			BoardImportNoteType.QR_CODE_SIMPLIFIED,
			BoardImportNoteType.CARD_REFERENCE_SIMPLIFIED,
		])("should give false for %s", (type) => {
			expect(isBoardImportNoteForMissingCardContent({ type })).toBe(false);
		});
	});

	describe("isBoardImportNoteForMissingContent", () => {
		it.each([
			BoardImportNoteType.ELEMENT_LEFT_OUT,
			BoardImportNoteType.CARD_LABEL_LEFT_OUT,
			BoardImportNoteType.TEXT_MEDIA_LEFT_OUT,
			BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.CONNECTIONS_LEFT_OUT,
		])("should give true for %s", (type) => {
			expect(isBoardImportNoteForMissingContent({ type })).toBe(true);
		});

		it.each([
			BoardImportNoteType.ELEMENT_SIMPLIFIED,
			BoardImportNoteType.FILE_REPLACED_BY_LINK,
			BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT,
			BoardImportNoteType.TEXT_FORMATTING_LOST,
			BoardImportNoteType.HIDDEN_CONTENT_VISIBLE,
		])("should give false for %s", (type) => {
			expect(isBoardImportNoteForMissingContent({ type })).toBe(false);
		});
	});

	describe("hasBoardImportJobNotes", () => {
		it("should give true for a job with a note", () => {
			const job = boardImportJobResponseFactory.build({ notes: [{ type: BoardImportNoteType.TEXT_FORMATTING_LOST }] });

			expect(hasBoardImportJobNotes(job)).toBe(true);
		});

		it("should give false for a job without notes", () => {
			const job = boardImportJobResponseFactory.build({ notes: [] });

			expect(hasBoardImportJobNotes(job)).toBe(false);
		});
	});

	describe("hasBoardImportJobMissingCardContent", () => {
		it("should give true for a job with a note for missing content of a card", () => {
			const job = boardImportJobResponseFactory.build({
				notes: [{ type: BoardImportNoteType.TEXT_FORMATTING_LOST }, { type: BoardImportNoteType.ELEMENT_LEFT_OUT }],
			});

			expect(hasBoardImportJobMissingCardContent(job)).toBe(true);
		});

		it("should give false for a job with notes for adjusted content and for the board or a section only", () => {
			const job = boardImportJobResponseFactory.build({
				notes: [
					{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
					{ type: BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT },
					{ type: BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT },
					{ type: BoardImportNoteType.CONNECTIONS_LEFT_OUT },
				],
			});

			expect(hasBoardImportJobMissingCardContent(job)).toBe(false);
		});

		it("should give false for a job without notes", () => {
			const job = boardImportJobResponseFactory.build({ notes: [] });

			expect(hasBoardImportJobMissingCardContent(job)).toBe(false);
		});
	});
});

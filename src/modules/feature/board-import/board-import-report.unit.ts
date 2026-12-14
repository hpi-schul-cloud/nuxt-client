import { BoardImportReportResult, getBoardImportNoteResult, getBoardImportReport } from "./board-import-report";
import { boardImportJobResponseFactory } from "@@/tests/test-utils";
import { BoardImportJobStatus, BoardImportNoteResponse, BoardImportNoteType } from "@api-board-import";

describe("board-import-report", () => {
	const buildJob = (notes: BoardImportNoteResponse[], total?: number) =>
		boardImportJobResponseFactory.build({
			status: BoardImportJobStatus.FINISHED,
			notes,
			progress: total === undefined ? undefined : { total, imported: total },
		});

	describe("getBoardImportNoteResult", () => {
		it.each([
			BoardImportNoteType.ELEMENT_LEFT_OUT,
			BoardImportNoteType.CARD_LABEL_LEFT_OUT,
			BoardImportNoteType.TEXT_MEDIA_LEFT_OUT,
			BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT,
			BoardImportNoteType.CONNECTIONS_LEFT_OUT,
		])("should give missing for %s", (type) => {
			expect(getBoardImportNoteResult({ type })).toBe(BoardImportReportResult.MISSING);
		});

		it.each([
			BoardImportNoteType.ELEMENT_SIMPLIFIED,
			BoardImportNoteType.FILE_REPLACED_BY_LINK,
			BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT,
			BoardImportNoteType.TEXT_FORMATTING_LOST,
			BoardImportNoteType.HIDDEN_CONTENT_VISIBLE,
			BoardImportNoteType.QR_CODE_SIMPLIFIED,
			BoardImportNoteType.CARD_REFERENCE_SIMPLIFIED,
		])("should give adjusted for %s", (type) => {
			expect(getBoardImportNoteResult({ type })).toBe(BoardImportReportResult.ADJUSTED);
		});
	});

	describe("getBoardImportReport", () => {
		describe("when the job has no notes", () => {
			it("should count all cards as complete", () => {
				const report = getBoardImportReport(buildJob([], 5));

				expect(report).toEqual({
					rows: [],
					generalNotes: [],
					counts: { complete: 5, adjusted: 0, missing: 0 },
					hasMissingContent: false,
				});
			});
		});

		describe("when the job has notes for cards", () => {
			const setup = () => {
				const simplified = {
					type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
					sectionTitle: "Section A",
					cardTitle: "Card 1",
				};
				const leftOut = { type: BoardImportNoteType.ELEMENT_LEFT_OUT, sectionTitle: "Section A", cardTitle: "Card 1" };
				const replaced = {
					type: BoardImportNoteType.FILE_REPLACED_BY_LINK,
					sectionTitle: "Section B",
					cardTitle: "Card 1",
				};
				const withoutTitle = {
					type: BoardImportNoteType.CARD_LABEL_LEFT_OUT,
					sectionTitle: "Section B",
					cardTitle: "",
				};
				const report = getBoardImportReport(buildJob([simplified, leftOut, replaced, withoutTitle], 10));

				return { report, simplified, leftOut, replaced, withoutTitle };
			};

			it("should give one row for each card, with missing before adjusted for the result", () => {
				const { report, simplified, leftOut, replaced, withoutTitle } = setup();

				expect(report.rows).toEqual([
					{
						sectionTitle: "Section A",
						cardTitle: "Card 1",
						result: BoardImportReportResult.MISSING,
						notes: [simplified, leftOut],
					},
					{
						sectionTitle: "Section B",
						cardTitle: "Card 1",
						result: BoardImportReportResult.ADJUSTED,
						notes: [replaced],
					},
					{ sectionTitle: "Section B", cardTitle: "", result: BoardImportReportResult.MISSING, notes: [withoutTitle] },
				]);
			});

			it("should count each card one time", () => {
				const { report } = setup();

				expect(report.counts).toEqual({ complete: 7, adjusted: 1, missing: 2 });
				expect(report.hasMissingContent).toBe(true);
			});
		});

		describe("when the job has notes for the board and for a section", () => {
			const setup = () => {
				const boardNote = { type: BoardImportNoteType.TEXT_FORMATTING_LOST };
				const sectionNote = { type: BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT, sectionTitle: "Section A" };
				const report = getBoardImportReport(buildJob([boardNote, sectionNote], 3));

				return { report, boardNote, sectionNote };
			};

			it("should give them as general notes and not count them as cards", () => {
				const { report, boardNote, sectionNote } = setup();

				expect(report).toEqual({
					rows: [],
					generalNotes: [boardNote, sectionNote],
					counts: { complete: 3, adjusted: 0, missing: 0 },
					hasMissingContent: false,
				});
			});
		});

		describe("when a general note is about missing content", () => {
			it("should tell that content is missing", () => {
				const report = getBoardImportReport(buildJob([{ type: BoardImportNoteType.CONNECTIONS_LEFT_OUT }], 3));

				expect(report.hasMissingContent).toBe(true);
			});
		});

		describe("when the job has no progress", () => {
			it("should count no complete cards", () => {
				const note = { type: BoardImportNoteType.ELEMENT_SIMPLIFIED, sectionTitle: "Section", cardTitle: "Card" };

				const report = getBoardImportReport(buildJob([note]));

				expect(report.counts).toEqual({ complete: 0, adjusted: 1, missing: 0 });
			});
		});
	});
});

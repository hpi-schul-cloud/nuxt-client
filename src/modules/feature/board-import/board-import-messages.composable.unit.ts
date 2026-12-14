import { useBoardImportMessages } from "./board-import-messages.composable";
import { boardImportJobResponseFactory, mountComposable } from "@@/tests/test-utils";
import { createTestingI18n } from "@@/tests/test-utils/setup";
import { BoardImportJobFailureReason, BoardImportNoteType, BoardImportSourceCheckStatus } from "@api-board-import";

describe("useBoardImportMessages", () => {
	const setup = () =>
		mountComposable(() => useBoardImportMessages(), {
			global: {
				plugins: [
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.dialog.failure.other": "other failure {reason}",
								"feature-board-import.job.cardCount": "{imported} of {total} cards",
								"feature-board-import.dialog.fileTooLarge": "too large {maxSize}",
								"feature-board-import.dialog.notes.elementLeftOut": "{element} / {section} / {card}",
								"feature-board-import.dialog.notes.elementSimplified": "{element} simplified / {section} / {card}",
								"feature-board-import.dialog.notes.element.h5p": "Interactive content (H5P)",
								"feature-board-import.dialog.notes.element.location": "Location",
								"feature-board-import.dialog.notes.element.other": "other element {kind}",
								"feature-board-import.dialog.notes.fileReplacedByLink": "link / {section} / {card}",
								"feature-board-import.dialog.notes.h5pKeptAsFile": "only a file / {section} / {card}",
								"feature-board-import.dialog.notes.qrCodeSimplified": "QR code / {section} / {card}",
								"feature-board-import.dialog.notes.cardReferenceSimplified": "reference / {section} / {card}",
								"feature-board-import.dialog.notes.textMediaLeftOut": "media / {section} / {card}",
								"feature-board-import.dialog.notes.sectionDescriptionLeftOut": "description / {section}",
								"feature-board-import.dialog.notes.cardLabelLeftOut": "label / {section} / {card}",
								"feature-board-import.dialog.notes.sectionAccessRestrictionLeftOut": "section access / {section}",
								"feature-board-import.dialog.notes.cardAccessRestrictionLeftOut": "card access / {section} / {card}",
								"feature-board-import.dialog.notes.withoutTitle": "without title",
								"feature-board-import.dialog.notes.other": "other note {type}",
								"components.cardElement.LinkElement": "Link",
								"components.cardElement.videoConferenceElement": "Video conference",
								"components.cardElement.collaborativeTextEditorElement": "Etherpad",
							},
						},
					}),
				],
			},
		});

	describe("getFailureMessage", () => {
		it.each([
			[BoardImportJobFailureReason.SOURCE_NOT_READABLE, "feature-board-import.dialog.failure.sourceNotReadable"],
			[
				BoardImportJobFailureReason.SOURCE_FILE_NOT_READABLE,
				"feature-board-import.dialog.failure.sourceFileNotReadable",
			],
			[BoardImportJobFailureReason.SOURCE_LINK_NOT_A_BOARD, "feature-board-import.dialog.failure.sourceLinkNotABoard"],
		])("should return the text of the reason %s that the user can understand", (reason, expectedKey) => {
			const { getFailureMessage } = setup();

			const message = getFailureMessage(reason);

			expect(message).toBe(expectedKey);
		});

		it("should return the general text with the reason for another reason", () => {
			const { getFailureMessage } = setup();
			const reason = BoardImportJobFailureReason.MAX_ATTEMPTS;

			const message = getFailureMessage(reason);

			expect(message).toBe(`other failure ${reason}`);
		});

		it("should return the general text when there is no reason", () => {
			const { getFailureMessage } = setup();

			const message = getFailureMessage();

			expect(message).toBe("feature-board-import.dialog.failure.unknown");
		});
	});

	describe("getCardCount", () => {
		it("should give the imported cards and all cards of the job", () => {
			const job = boardImportJobResponseFactory.build({ progress: { total: 42, imported: 12 } });

			expect(setup().getCardCount(job)).toBe("12 of 42 cards");
		});

		it("should give no count for a job without progress", () => {
			expect(setup().getCardCount(boardImportJobResponseFactory.build())).toBeUndefined();
		});

		it("should give no count for a board without cards", () => {
			const job = boardImportJobResponseFactory.build({ progress: { total: 0, imported: 0 } });

			expect(setup().getCardCount(job)).toBeUndefined();
		});

		it("should give no count without a job", () => {
			expect(setup().getCardCount()).toBeUndefined();
		});
	});

	describe("getErrorMessage", () => {
		it.each([
			["BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON", "feature-board-import.dialog.fileRejected.notJson"],
			[
				"BOARD_IMPORT_EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED",
				"feature-board-import.dialog.fileRejected.formatVersionNotSupported",
			],
			["BOARD_IMPORT_EDUMAPS_MAP_TITLE_MISSING", "feature-board-import.dialog.fileRejected.mapTitleMissing"],
			["BOARD_IMPORT_LINK_INVALID", "feature-board-import.dialog.linkRejected.invalid"],
			["BOARD_IMPORT_SOURCE_UNKNOWN", "feature-board-import.dialog.linkRejected.sourceUnknown"],
			["BOARD_IMPORT_SOURCE_DISABLED", "feature-board-import.dialog.linkRejected.sourceDisabled"],
			["BOARD_IMPORT_JOB_LIMIT_REACHED", "feature-board-import.dialog.jobLimitReached"],
		])("should return the text of the error type %s", (errorType, expectedKey) => {
			const { getErrorMessage } = setup();

			const message = getErrorMessage(errorType);

			expect(message).toBe(expectedKey);
		});

		it("should return the text with the maximum size for a file that is too large", () => {
			const { getErrorMessage } = setup();

			const message = getErrorMessage("BOARD_IMPORT_FILE_TOO_LARGE");

			expect(message).toBe("too large 2 MB");
		});

		it.each([["FORBIDDEN"], [undefined]])("should return no text for the error type %s", (errorType) => {
			const { getErrorMessage } = setup();

			const message = getErrorMessage(errorType);

			expect(message).toBeUndefined();
		});
	});

	describe("getCheckStatusError", () => {
		it.each([
			[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD, "feature-board-import.dialog.check.linkNotABoard", "link"],
			[BoardImportSourceCheckStatus.BOARD_NOT_SHARED, "feature-board-import.dialog.check.boardNotShared", "link"],
			[
				BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED,
				"feature-board-import.dialog.check.boardTypeNotSupported",
				"link",
			],
			[BoardImportSourceCheckStatus.FILE_NOT_READABLE, "feature-board-import.dialog.check.fileNotReadable", "file"],
		])("should return the text and the field of the status %s", (status, expectedKey, expectedField) => {
			const { getCheckStatusError } = setup();

			const error = getCheckStatusError(status, "Padlet");

			expect(error).toEqual({ field: expectedField, message: expectedKey });
		});

		it.each([
			[BoardImportSourceCheckStatus.READABLE],
			[BoardImportSourceCheckStatus.FILE_REQUIRED],
			[BoardImportSourceCheckStatus.NOT_CHECKED],
		])("should return nothing for the status %s", (status) => {
			const { getCheckStatusError } = setup();

			const error = getCheckStatusError(status, "Padlet");

			expect(error).toBeUndefined();
		});
	});

	describe("getErrorField", () => {
		it.each([
			["BOARD_IMPORT_FILE_TOO_LARGE", "file"],
			["BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON", "file"],
			["BOARD_IMPORT_EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED", "file"],
			["BOARD_IMPORT_EDUMAPS_MAP_TITLE_MISSING", "file"],
			["BOARD_IMPORT_LINK_INVALID", "link"],
			["BOARD_IMPORT_SOURCE_UNKNOWN", "link"],
			["BOARD_IMPORT_SOURCE_DISABLED", "source"],
		])("should return the field of the error type %s", (errorType, expectedField) => {
			const { getErrorField } = setup();

			const field = getErrorField(errorType);

			expect(field).toBe(expectedField);
		});

		it.each([["BOARD_IMPORT_JOB_LIMIT_REACHED"], ["FORBIDDEN"], [undefined]])(
			"should return no field for the error type %s",
			(errorType) => {
				const { getErrorField } = setup();

				const field = getErrorField(errorType);

				expect(field).toBeUndefined();
			}
		);
	});

	describe("getNoteMessage", () => {
		it("should return the text of a board note", () => {
			const { getNoteMessage } = setup();

			const messages = [
				BoardImportNoteType.BOARD_TITLE_SHORTENED,
				BoardImportNoteType.BOARD_TITLE_REPLACED,
				BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT,
				BoardImportNoteType.TEXT_FORMATTING_LOST,
				BoardImportNoteType.HIDDEN_CONTENT_VISIBLE,
				BoardImportNoteType.MAP_VIEW_LEFT_OUT,
				BoardImportNoteType.FREE_ARRANGEMENT_LEFT_OUT,
				BoardImportNoteType.CONNECTIONS_LEFT_OUT,
				BoardImportNoteType.SOURCE_LAYOUT_NOT_KNOWN,
			].map((type) => getNoteMessage({ type }));

			expect(messages).toEqual([
				"feature-board-import.dialog.notes.boardTitleShortened",
				"feature-board-import.dialog.notes.boardTitleReplaced",
				"feature-board-import.dialog.notes.boardDescriptionLeftOut",
				"feature-board-import.dialog.notes.textFormattingLost",
				"feature-board-import.dialog.notes.hiddenContentVisible",
				"feature-board-import.dialog.notes.mapViewLeftOut",
				"feature-board-import.dialog.notes.freeArrangementLeftOut",
				"feature-board-import.dialog.notes.connectionsLeftOut",
				"feature-board-import.dialog.notes.sourceLayoutNotKnown",
			]);
		});

		it("should return the section of a section description that was left out", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT,
				sectionTitle: "Section",
			});

			expect(message).toBe("description / Section");
		});

		it("should return the section and the card of a card label that was left out", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.CARD_LABEL_LEFT_OUT,
				sectionTitle: "Section",
				cardTitle: "",
			});

			expect(message).toBe("label / Section / without title");
		});

		it.each([
			[BoardImportNoteType.QR_CODE_SIMPLIFIED, "QR code / Section / Card"],
			[BoardImportNoteType.CARD_REFERENCE_SIMPLIFIED, "reference / Section / Card"],
			[BoardImportNoteType.TEXT_MEDIA_LEFT_OUT, "media / Section / Card"],
		])("should return the section and the card of a note of the type %s", (type, expectedMessage) => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({ type, sectionTitle: "Section", cardTitle: "Card" });

			expect(message).toBe(expectedMessage);
		});

		it("should return the section of a section that was not visible to all readers in the source", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT,
				sectionTitle: "Section",
			});

			expect(message).toBe("section access / Section");
		});

		it("should return the section and the card of a card that was not visible to all readers in the source", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT,
				sectionTitle: "Section",
				cardTitle: "",
			});

			expect(message).toBe("card access / Section / without title");
		});

		it("should return the element, the section and the card of an element that was left out", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_LEFT_OUT,
				elementType: "link",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Link / Section / Card");
		});

		it("should return the element, the section and the card of an element that was simplified", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
				elementType: "video-conference",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Video conference simplified / Section / Card");
		});

		it("should name a collaborative text as the element of the board", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
				elementType: "collaborative-text",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Etherpad simplified / Section / Card");
		});

		it("should say that an H5P file is only a file in the board", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
				elementType: "file",
				elementKind: "h5p",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("only a file / Section / Card");
		});

		it("should name an H5P file that was left out as interactive content", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_LEFT_OUT,
				elementType: "file",
				elementKind: "h5p",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Interactive content (H5P) / Section / Card");
		});

		it("should use the texts of the element type when an element that is not a file has the kind h5p", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
				elementType: "link",
				elementKind: "h5p",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Link simplified / Section / Card");
		});

		it("should return the name of a location that was simplified", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
				elementType: "location",
				sectionTitle: "Section",
				cardTitle: "Card",
			});

			expect(message).toBe("Location simplified / Section / Card");
		});

		it("should return the section and the card of a file that was replaced by a link", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.FILE_REPLACED_BY_LINK,
				sectionTitle: "Section",
				cardTitle: "Card",
				elementType: "file",
			});

			expect(message).toBe("link / Section / Card");
		});

		it("should use a placeholder for a missing section or card title", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({ type: BoardImportNoteType.ELEMENT_LEFT_OUT, elementType: "link" });

			expect(message).toBe("Link / without title / without title");
		});

		it("should use the kind of an element without its own text", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_LEFT_OUT,
				elementType: "not-supported",
				elementKind: "ExternalTool",
			});

			expect(message).toBe("other element ExternalTool / without title / without title");
		});

		it("should use the element type when the element kind is empty", () => {
			const { getNoteMessage } = setup();

			const message = getNoteMessage({
				type: BoardImportNoteType.ELEMENT_LEFT_OUT,
				elementType: "not-supported",
				elementKind: "",
			});

			expect(message).toBe("other element not-supported / without title / without title");
		});

		it("should return the general text with the type for an unknown note type", () => {
			const { getNoteMessage } = setup();
			const type = "card-left-out" as BoardImportNoteType;

			const message = getNoteMessage({ type, sectionTitle: "Section" });

			expect(message).toBe(`other note ${type}`);
		});
	});
});

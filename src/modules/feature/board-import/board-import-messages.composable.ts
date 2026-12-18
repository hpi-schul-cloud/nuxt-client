import { getBoardImportProgress } from "./board-import-progress";
import { BOARD_IMPORT_SOURCE_LABELS, BoardImportSource } from "./board-import-source";
import { formatBytes } from "@/utils/fileSize";
import {
	BoardImportJobFailureReason,
	BoardImportJobResponse,
	BoardImportNoteResponse,
	BoardImportNoteType,
	BoardImportSourceCheckStatus,
} from "@api-board-import";
import { BoardImportErrorType } from "@data-board-import";
import { useI18n } from "vue-i18n";

// Must match the limit of the Edumaps source in the server.
export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

// Only the statuses that block the start have a text. All of them are about the link.
const checkStatusKeys: Partial<Record<BoardImportSourceCheckStatus, string>> = {
	[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD]: "feature-board-import.dialog.check.linkNotABoard",
	[BoardImportSourceCheckStatus.BOARD_NOT_SHARED]: "feature-board-import.dialog.check.boardNotShared",
	[BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED]: "feature-board-import.dialog.check.boardTypeNotSupported",
};

export type BoardImportErrorField = "source" | "link" | "file";

// An error type without a field is not about one input of the form. The text for a file that is too large has a
// parameter, so it has no key here.
const errorTypes: Record<string, { key?: string; field?: BoardImportErrorField }> = {
	[BoardImportErrorType.FILE_TOO_LARGE]: { field: "file" },
	[BoardImportErrorType.EDUMAPS_FILE_NOT_JSON]: {
		key: "feature-board-import.dialog.fileRejected.notJson",
		field: "file",
	},
	[BoardImportErrorType.EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED]: {
		key: "feature-board-import.dialog.fileRejected.formatVersionNotSupported",
		field: "file",
	},
	[BoardImportErrorType.EDUMAPS_MAP_TITLE_MISSING]: {
		key: "feature-board-import.dialog.fileRejected.mapTitleMissing",
		field: "file",
	},
	[BoardImportErrorType.LINK_INVALID]: { key: "feature-board-import.dialog.linkRejected.invalid", field: "link" },
	[BoardImportErrorType.SOURCE_UNKNOWN]: {
		key: "feature-board-import.dialog.linkRejected.sourceUnknown",
		field: "link",
	},
	[BoardImportErrorType.SOURCE_DISABLED]: {
		key: "feature-board-import.dialog.linkRejected.sourceDisabled",
		field: "source",
	},
	[BoardImportErrorType.JOB_LIMIT_REACHED]: { key: "feature-board-import.dialog.jobLimitReached" },
};

// Other reasons are internal and get the general text with the reason code.
const failureReasonKeys: Partial<Record<BoardImportJobFailureReason, string>> = {
	[BoardImportJobFailureReason.SOURCE_NOT_READABLE]: "feature-board-import.dialog.failure.sourceNotReadable",
	[BoardImportJobFailureReason.SOURCE_LINK_NOT_A_BOARD]: "feature-board-import.dialog.failure.sourceLinkNotABoard",
	[BoardImportJobFailureReason.SOURCE_BOARD_TYPE_NOT_SUPPORTED]:
		"feature-board-import.dialog.failure.sourceBoardTypeNotSupported",
	[BoardImportJobFailureReason.SOURCE_RESPONSE_TOO_LARGE]: "feature-board-import.dialog.failure.sourceTooLarge",
	[BoardImportJobFailureReason.SOURCE_FILE_NOT_READABLE]: "feature-board-import.dialog.failure.sourceFileNotReadable",
	[BoardImportJobFailureReason.BOARD_API_FORBIDDEN]: "feature-board-import.dialog.failure.forbidden",
	[BoardImportJobFailureReason.MAX_DURATION]: "feature-board-import.dialog.failure.maxDuration",
};

const elementKeys: Record<string, string> = {
	link: "components.cardElement.LinkElement",
	file: "components.cardElement.fileElement",
	"video-conference": "components.cardElement.videoConferenceElement",
	"collaborative-text": "components.cardElement.collaborativeTextEditorElement",
	location: "feature-board-import.dialog.notes.element.location",
};

// Other elements also send their kind, for example an element that the board does not support.
const isH5pFile = (note: BoardImportNoteResponse): boolean => note.elementType === "file" && note.elementKind === "h5p";

// These notes are for the whole board. Their texts name no place.
const boardNoteKeys: Partial<Record<BoardImportNoteType, string>> = {
	[BoardImportNoteType.BOARD_TITLE_SHORTENED]: "feature-board-import.dialog.notes.boardTitleShortened",
	[BoardImportNoteType.BOARD_TITLE_REPLACED]: "feature-board-import.dialog.notes.boardTitleReplaced",
	[BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT]: "feature-board-import.dialog.notes.boardDescriptionLeftOut",
	[BoardImportNoteType.TEXT_FORMATTING_LOST]: "feature-board-import.dialog.notes.textFormattingLost",
	[BoardImportNoteType.HIDDEN_CONTENT_VISIBLE]: "feature-board-import.dialog.notes.hiddenContentVisible",
	[BoardImportNoteType.MAP_VIEW_LEFT_OUT]: "feature-board-import.dialog.notes.mapViewLeftOut",
	[BoardImportNoteType.FREE_ARRANGEMENT_LEFT_OUT]: "feature-board-import.dialog.notes.freeArrangementLeftOut",
	[BoardImportNoteType.CONNECTIONS_LEFT_OUT]: "feature-board-import.dialog.notes.connectionsLeftOut",
	[BoardImportNoteType.SOURCE_LAYOUT_NOT_KNOWN]: "feature-board-import.dialog.notes.sourceLayoutNotKnown",
};

// The texts of these notes name the place of the note. A text uses only the parameters that it needs.
const placedNoteKeys: Partial<Record<BoardImportNoteType, string>> = {
	[BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT]: "feature-board-import.dialog.notes.sectionDescriptionLeftOut",
	[BoardImportNoteType.CARD_LABEL_LEFT_OUT]: "feature-board-import.dialog.notes.cardLabelLeftOut",
	[BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT]: "feature-board-import.dialog.notes.cardAccessRestrictionLeftOut",
	[BoardImportNoteType.ELEMENT_LEFT_OUT]: "feature-board-import.dialog.notes.elementLeftOut",
	[BoardImportNoteType.ELEMENT_SIMPLIFIED]: "feature-board-import.dialog.notes.elementSimplified",
	[BoardImportNoteType.FILE_REPLACED_BY_LINK]: "feature-board-import.dialog.notes.fileReplacedByLink",
	[BoardImportNoteType.QR_CODE_SIMPLIFIED]: "feature-board-import.dialog.notes.qrCodeSimplified",
	[BoardImportNoteType.CARD_REFERENCE_SIMPLIFIED]: "feature-board-import.dialog.notes.cardReferenceSimplified",
	[BoardImportNoteType.TEXT_MEDIA_LEFT_OUT]: "feature-board-import.dialog.notes.textMediaLeftOut",
};

export const useBoardImportMessages = () => {
	const { t } = useI18n();

	const getFailureMessage = (reason?: BoardImportJobFailureReason): string => {
		const key = reason ? failureReasonKeys[reason] : undefined;
		if (key) return t(key);
		if (reason) return t("feature-board-import.dialog.failure.other", { reason });

		return t("feature-board-import.dialog.failure.unknown");
	};

	const getSourceLabel = (sourceType: string): string =>
		BOARD_IMPORT_SOURCE_LABELS[sourceType as BoardImportSource] ?? sourceType;

	// The job has the title of the board only after the import has read the source.
	const getJobTitle = (job: BoardImportJobResponse): string => {
		if (job.title) return job.title;

		return t("feature-board-import.job.titleFallback", { source: getSourceLabel(job.sourceType) });
	};

	const getCardCount = (job?: BoardImportJobResponse): string | undefined => {
		const progress = getBoardImportProgress(job);
		if (!progress) return undefined;

		return t("feature-board-import.job.cardCount", { imported: progress.imported, total: progress.total });
	};

	const getFileTooLargeMessage = (): string =>
		t("feature-board-import.dialog.fileTooLarge", { maxSize: formatBytes(MAX_FILE_SIZE_BYTES) });

	const getErrorMessage = (errorType?: string): string | undefined => {
		if (errorType === BoardImportErrorType.FILE_TOO_LARGE) return getFileTooLargeMessage();
		const key = errorType ? errorTypes[errorType]?.key : undefined;

		return key ? t(key) : undefined;
	};

	const getErrorField = (errorType?: string): BoardImportErrorField | undefined =>
		errorType ? errorTypes[errorType]?.field : undefined;

	const getCheckStatusError = (
		status: BoardImportSourceCheckStatus,
		sourceLabel: string
	): { field: "link"; message: string } | undefined => {
		const key = checkStatusKeys[status];

		return key ? { field: "link", message: t(key, { source: sourceLabel }) } : undefined;
	};

	const getElementName = (note: BoardImportNoteResponse): string => {
		if (isH5pFile(note)) return t("feature-board-import.dialog.notes.element.h5p");
		const key = note.elementType ? elementKeys[note.elementType] : undefined;
		if (key) return t(key);

		const kind = note.elementKind || note.elementType || "";

		return t("feature-board-import.dialog.notes.element.other", { kind });
	};

	const getNoteMessage = (note: BoardImportNoteResponse): string => {
		const boardNoteKey = boardNoteKeys[note.type];
		if (boardNoteKey) return t(boardNoteKey);

		// A card title is also sent for a card without title, so only a note for a section has none.
		const isSectionAccessNote =
			note.type === BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT && note.cardTitle === undefined;
		// The board has an H5P file of the source only as a file.
		const isH5pFileNote = note.type === BoardImportNoteType.ELEMENT_SIMPLIFIED && isH5pFile(note);
		let placedNoteKey = placedNoteKeys[note.type];
		if (isSectionAccessNote) {
			placedNoteKey = "feature-board-import.dialog.notes.sectionAccessRestrictionLeftOut";
		} else if (isH5pFileNote) {
			placedNoteKey = "feature-board-import.dialog.notes.h5pKeptAsFile";
		}
		if (placedNoteKey) {
			const withoutTitle = t("feature-board-import.dialog.notes.withoutTitle");

			return t(placedNoteKey, {
				element: getElementName(note),
				section: note.sectionTitle || withoutTitle,
				card: note.cardTitle || withoutTitle,
			});
		}

		return t("feature-board-import.dialog.notes.other", { type: note.type });
	};

	return {
		getFailureMessage,
		getNoteMessage,
		getErrorMessage,
		getErrorField,
		getCheckStatusError,
		getFileTooLargeMessage,
		getJobTitle,
		getSourceLabel,
		getCardCount,
	};
};

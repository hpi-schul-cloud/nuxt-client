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
import { useI18n } from "vue-i18n";

// Must match the limit of the Edumaps source in the server.
export const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

const FILE_TOO_LARGE_ERROR_TYPE = "BOARD_IMPORT_FILE_TOO_LARGE";

// The check has no text for this error, because the import can still start.
export const CHECK_LIMIT_REACHED_ERROR_TYPE = "BOARD_IMPORT_SOURCE_CHECK_LIMIT_REACHED";

const checkStatusKeys: Partial<Record<BoardImportSourceCheckStatus, string>> = {
	[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD]: "feature-board-import.dialog.check.linkNotABoard",
	[BoardImportSourceCheckStatus.BOARD_NOT_SHARED]: "feature-board-import.dialog.check.boardNotShared",
	[BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED]: "feature-board-import.dialog.check.boardTypeNotSupported",
	[BoardImportSourceCheckStatus.FILE_NOT_READABLE]: "feature-board-import.dialog.check.fileNotReadable",
};

export const checkStatusFields: Record<BoardImportSourceCheckStatus, "link" | "file"> = {
	[BoardImportSourceCheckStatus.READABLE]: "link",
	[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD]: "link",
	[BoardImportSourceCheckStatus.BOARD_NOT_SHARED]: "link",
	[BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED]: "link",
	[BoardImportSourceCheckStatus.FILE_NOT_READABLE]: "file",
	[BoardImportSourceCheckStatus.FILE_REQUIRED]: "link",
	[BoardImportSourceCheckStatus.NOT_CHECKED]: "link",
};

const errorTypeKeys: Record<string, string> = {
	BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON: "feature-board-import.dialog.fileRejected.notJson",
	BOARD_IMPORT_EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED:
		"feature-board-import.dialog.fileRejected.formatVersionNotSupported",
	BOARD_IMPORT_EDUMAPS_MAP_TITLE_MISSING: "feature-board-import.dialog.fileRejected.mapTitleMissing",
	BOARD_IMPORT_LINK_INVALID: "feature-board-import.dialog.linkRejected.invalid",
	BOARD_IMPORT_SOURCE_UNKNOWN: "feature-board-import.dialog.linkRejected.sourceUnknown",
	BOARD_IMPORT_SOURCE_DISABLED: "feature-board-import.dialog.linkRejected.sourceDisabled",
	BOARD_IMPORT_JOB_LIMIT_REACHED: "feature-board-import.dialog.jobLimitReached",
};

export type BoardImportErrorField = "source" | "link" | "file";

// An error type without a field here is not about one input of the form.
const errorTypeFields: Record<string, BoardImportErrorField> = {
	[FILE_TOO_LARGE_ERROR_TYPE]: "file",
	BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON: "file",
	BOARD_IMPORT_EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED: "file",
	BOARD_IMPORT_EDUMAPS_MAP_TITLE_MISSING: "file",
	BOARD_IMPORT_LINK_INVALID: "link",
	BOARD_IMPORT_SOURCE_UNKNOWN: "link",
	BOARD_IMPORT_SOURCE_DISABLED: "source",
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

// The texts of these notes name the place of the note. A text uses only the parameters that it needs.
const placedNoteKeys: Partial<Record<BoardImportNoteType, string>> = {
	[BoardImportNoteType.SECTION_DESCRIPTION_LEFT_OUT]: "feature-board-import.dialog.notes.sectionDescriptionLeftOut",
	[BoardImportNoteType.CARD_LABEL_LEFT_OUT]: "feature-board-import.dialog.notes.cardLabelLeftOut",
	[BoardImportNoteType.ACCESS_RESTRICTION_LEFT_OUT]: "feature-board-import.dialog.notes.cardAccessRestrictionLeftOut",
	[BoardImportNoteType.ELEMENT_LEFT_OUT]: "feature-board-import.dialog.notes.elementLeftOut",
	[BoardImportNoteType.ELEMENT_SIMPLIFIED]: "feature-board-import.dialog.notes.elementSimplified",
	[BoardImportNoteType.FILE_REPLACED_BY_LINK]: "feature-board-import.dialog.notes.fileReplacedByLink",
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
		if (errorType === FILE_TOO_LARGE_ERROR_TYPE) return getFileTooLargeMessage();
		const key = errorType ? errorTypeKeys[errorType] : undefined;

		return key ? t(key) : undefined;
	};

	const getErrorField = (errorType?: string): BoardImportErrorField | undefined =>
		errorType ? errorTypeFields[errorType] : undefined;

	const getCheckStatusMessage = (status: BoardImportSourceCheckStatus, sourceLabel: string): string | undefined => {
		const key = checkStatusKeys[status];

		return key ? t(key, { source: sourceLabel }) : undefined;
	};

	const getElementName = (note: BoardImportNoteResponse): string => {
		if (isH5pFile(note)) return t("feature-board-import.dialog.notes.element.h5p");
		const key = note.elementType ? elementKeys[note.elementType] : undefined;
		if (key) return t(key);

		const kind = note.elementKind || note.elementType || "";

		return t("feature-board-import.dialog.notes.element.other", { kind });
	};

	const getNoteMessage = (note: BoardImportNoteResponse): string => {
		if (note.type === BoardImportNoteType.BOARD_TITLE_SHORTENED) {
			return t("feature-board-import.dialog.notes.boardTitleShortened");
		}
		if (note.type === BoardImportNoteType.BOARD_TITLE_REPLACED) {
			return t("feature-board-import.dialog.notes.boardTitleReplaced");
		}
		if (note.type === BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT) {
			return t("feature-board-import.dialog.notes.boardDescriptionLeftOut");
		}
		if (note.type === BoardImportNoteType.TEXT_FORMATTING_LOST) {
			return t("feature-board-import.dialog.notes.textFormattingLost");
		}
		if (note.type === BoardImportNoteType.MAP_VIEW_LEFT_OUT) {
			return t("feature-board-import.dialog.notes.mapViewLeftOut");
		}
		if (note.type === BoardImportNoteType.FREE_ARRANGEMENT_LEFT_OUT) {
			return t("feature-board-import.dialog.notes.freeArrangementLeftOut");
		}
		if (note.type === BoardImportNoteType.CONNECTIONS_LEFT_OUT) {
			return t("feature-board-import.dialog.notes.connectionsLeftOut");
		}
		if (note.type === BoardImportNoteType.SOURCE_LAYOUT_NOT_KNOWN) {
			return t("feature-board-import.dialog.notes.sourceLayoutNotKnown");
		}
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
		getCheckStatusMessage,
		getFileTooLargeMessage,
		getJobTitle,
		getSourceLabel,
		getCardCount,
	};
};

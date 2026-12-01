import { BoardImportJobFailureReason, BoardImportNoteResponse, BoardImportNoteType } from "@api-board-import";
import { useI18n } from "vue-i18n";

// Other reasons are internal and get the general text with the reason code.
const failureReasonKeys: Partial<Record<BoardImportJobFailureReason, string>> = {
	[BoardImportJobFailureReason.SOURCE_NOT_READABLE]: "feature-board-import.dialog.failure.sourceNotReadable",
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
};

const elementNoteKeys: Partial<Record<BoardImportNoteType, string>> = {
	[BoardImportNoteType.ELEMENT_LEFT_OUT]: "feature-board-import.dialog.notes.elementLeftOut",
	[BoardImportNoteType.ELEMENT_SIMPLIFIED]: "feature-board-import.dialog.notes.elementSimplified",
};

export const useBoardImportMessages = () => {
	const { t } = useI18n();

	const getFailureMessage = (reason?: BoardImportJobFailureReason): string => {
		const key = reason ? failureReasonKeys[reason] : undefined;
		if (key) return t(key);
		if (reason) return t("feature-board-import.dialog.failure.other", { reason });

		return t("feature-board-import.dialog.failure.unknown");
	};

	const getElementName = (note: BoardImportNoteResponse): string => {
		const key = note.elementType ? elementKeys[note.elementType] : undefined;
		if (key) return t(key);

		const kind = note.elementKind || note.elementType || "";

		return t("feature-board-import.dialog.notes.element.other", { kind });
	};

	const getNoteMessage = (note: BoardImportNoteResponse): string => {
		if (note.type === BoardImportNoteType.BOARD_TITLE_SHORTENED) {
			return t("feature-board-import.dialog.notes.boardTitleShortened");
		}
		if (note.type === BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT) {
			return t("feature-board-import.dialog.notes.boardDescriptionLeftOut");
		}
		if (note.type === BoardImportNoteType.TEXT_FORMATTING_LOST) {
			return t("feature-board-import.dialog.notes.textFormattingLost");
		}
		const elementNoteKey = elementNoteKeys[note.type];
		if (elementNoteKey) {
			const withoutTitle = t("feature-board-import.dialog.notes.withoutTitle");

			return t(elementNoteKey, {
				element: getElementName(note),
				section: note.sectionTitle || withoutTitle,
				card: note.cardTitle || withoutTitle,
			});
		}

		return t("feature-board-import.dialog.notes.other", { type: note.type });
	};

	return { getFailureMessage, getNoteMessage };
};

import { BoardImportJobFailureReason, BoardImportNoteResponse, BoardImportNoteType } from "@api-board-import";
import { useI18n } from "vue-i18n";

// Reasons without a key get the general text with the reason code. The user cannot fix them.
const failureReasonKeys: Partial<Record<BoardImportJobFailureReason, string>> = {
	[BoardImportJobFailureReason.SOURCE_NOT_READABLE]: "feature-board-import.dialog.failure.sourceNotReadable",
	[BoardImportJobFailureReason.SOURCE_BOARD_TYPE_NOT_SUPPORTED]:
		"feature-board-import.dialog.failure.sourceBoardTypeNotSupported",
	[BoardImportJobFailureReason.SOURCE_RESPONSE_TOO_LARGE]: "feature-board-import.dialog.failure.sourceTooLarge",
	[BoardImportJobFailureReason.BOARD_API_FORBIDDEN]: "feature-board-import.dialog.failure.forbidden",
	[BoardImportJobFailureReason.MAX_DURATION]: "feature-board-import.dialog.failure.maxDuration",
	[BoardImportJobFailureReason.SOURCE_LINK_REJECTED]: "feature-board-import.dialog.failure.sourceLinkRejected",
	[BoardImportJobFailureReason.SOURCE_TOO_MANY_REDIRECTS]: "feature-board-import.dialog.failure.sourceLinkRejected",
};

const elementKeys: Record<string, string> = {
	text: "components.cardElement.richTextElement",
	link: "components.cardElement.LinkElement",
	file: "components.cardElement.fileElement",
	"video-conference": "components.cardElement.videoConferenceElement",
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
		if (note.type === BoardImportNoteType.ELEMENT_LEFT_OUT) {
			const withoutTitle = t("feature-board-import.dialog.notes.withoutTitle");

			return t("feature-board-import.dialog.notes.elementLeftOut", {
				element: getElementName(note),
				section: note.sectionTitle || withoutTitle,
				card: note.cardTitle || withoutTitle,
			});
		}

		return t("feature-board-import.dialog.notes.other", { type: note.type });
	};

	return { getFailureMessage, getNoteMessage };
};

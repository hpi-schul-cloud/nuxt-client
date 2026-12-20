import { type BoardImportErrorField, useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportSource, isFileSource, parseBoardImportSource } from "./board-import-source";
import { BoardImportSourceCheckStatus } from "@api-board-import";
import { BoardImportErrorType, useBoardImportSourceCheck } from "@data-board-import";
import { useDebounceFn } from "@vueuse/core";
import { computed, Ref, ref } from "vue";

export const LINK_CHECK_DEBOUNCE_MS = 500;

// The link and the file stay when the source changes. The check uses only the input of the selected source.
export const useBoardImportInputCheck = (options: {
	source: Ref<BoardImportSource>;
	link: Ref<string>;
	fileContent: Ref<string | undefined>;
	isSourceEnabled: (source: BoardImportSource) => boolean;
}) => {
	const { source, link, fileContent, isSourceEnabled } = options;
	const { getErrorMessage, getErrorField, getCheckStatusError, getSourceLabel } = useBoardImportMessages();
	const {
		result,
		isChecking: isRequestRunning,
		errorType,
		isNotChecked,
		checkLink,
		checkFile,
		reset,
	} = useBoardImportSourceCheck();

	const isFileSourceSelected = computed(() => isFileSource(source.value));
	// The link changed and its check has not started yet.
	const isLinkCheckPending = ref(false);
	// The input that the last check started for. The same input is not checked twice.
	const checkedInput = ref<{ kind: "file" | "link"; source: BoardImportSource; input: string }>();

	const isChecking = computed(() => isRequestRunning.value || isLinkCheckPending.value);

	const isLinkSourceDisabled = computed(() => {
		if (checkedInput.value?.kind !== "link" || isRequestRunning.value) return false;
		const answerSource = parseBoardImportSource(result.value?.sourceType ?? "");

		return !!answerSource && !isSourceEnabled(answerSource);
	});

	// An error of a field that the selected source does not show cannot show at the field.
	const isFieldShown = (field: BoardImportErrorField): boolean =>
		field === "source" || (field === "file") === isFileSourceSelected.value;

	const fieldError = computed<{ field: BoardImportErrorField; message: string } | undefined>(() => {
		if (isRequestRunning.value) return undefined;

		const status = result.value?.status;
		if (status) {
			const error = getCheckStatusError(status, getSourceLabel(result.value?.sourceType ?? ""));

			return error && isFieldShown(error.field) ? error : undefined;
		}

		const isLinkCheck = checkedInput.value?.kind === "link";
		// The server rejects a link that is no https URL with a general validation error.
		const type =
			isLinkCheck && errorType.value === BoardImportErrorType.VALIDATION_ERROR
				? BoardImportErrorType.LINK_INVALID
				: errorType.value;
		const message = getErrorMessage(type);
		const errorField = getErrorField(type);
		// An error of the source that comes from a link belongs to the link field.
		const field = isLinkCheck && errorField === "source" ? "link" : errorField;

		return message && field && isFieldShown(field) ? { field, message } : undefined;
	});

	// An answer that the form cannot show at a visible field counts as "not checked".
	const isAnswerUnhandled = computed(() => {
		const answer = result.value;
		if (!answer || answer.status === BoardImportSourceCheckStatus.READABLE || fieldError.value) return false;

		return !(answer.status === BoardImportSourceCheckStatus.FILE_REQUIRED && parseBoardImportSource(answer.sourceType));
	});
	const isSkipped = computed(
		() =>
			!isRequestRunning.value &&
			(isNotChecked.value || (!!errorType.value && !fieldError.value) || isAnswerUnhandled.value)
	);
	const isPassed = computed(
		() =>
			!isRequestRunning.value &&
			(isSkipped.value || (!errorType.value && result.value?.status === BoardImportSourceCheckStatus.READABLE))
	);
	const previewBoard = computed(() =>
		!isRequestRunning.value && result.value?.status === BoardImportSourceCheckStatus.READABLE
			? result.value.board
			: undefined
	);

	const checkInput = async (): Promise<void> => {
		const isFile = isFileSourceSelected.value;
		const input = isFile ? fileContent.value : link.value;
		if (input === undefined || (!isFile && !input)) return;

		const kind = isFile ? "file" : "link";
		const last = checkedInput.value;
		if (last?.kind === kind && last.source === source.value && last.input === input) return;

		checkedInput.value = { kind, source: source.value, input };
		if (isFile) await checkFile(source.value, input);
		else await checkLink(input);
	};

	const clear = (): void => {
		checkedInput.value = undefined;
		isLinkCheckPending.value = false;
		reset();
	};

	const checkInputDebounced = useDebounceFn(async (): Promise<void> => {
		isLinkCheckPending.value = false;
		await checkInput();
	}, LINK_CHECK_DEBOUNCE_MS);

	// For a link that changes while the user types.
	const checkChangedLink = (): void => {
		clear();
		isLinkCheckPending.value = !!link.value && !isFileSourceSelected.value;
		checkInputDebounced();
	};

	// The user can share the board in another tab, so the same link gets a new check.
	const checkAgainWhenNotShared = (): void => {
		if (result.value?.status !== BoardImportSourceCheckStatus.BOARD_NOT_SHARED || isRequestRunning.value) return;

		checkedInput.value = undefined;
		checkInput();
	};

	return {
		result,
		isChecking,
		isPassed,
		isSkipped,
		previewBoard,
		fieldError,
		isLinkSourceDisabled,
		isFieldShown,
		checkInput,
		checkChangedLink,
		checkAgainWhenNotShared,
		clear,
	};
};

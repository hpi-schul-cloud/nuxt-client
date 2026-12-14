<template>
	<SvsDialog
		v-model="isOpen"
		:title="dialogTitle"
		data-testid="board-import-dialog"
		confirm-btn-lang-key="feature-board-import.dialog.start"
		:max-width="560"
		is-open-state-managed-externally
		:is-loading="isStarting || isReadingFile"
		:confirm-btn-disabled="isStartDisabled"
		@confirm="onConfirm"
		@cancel="isOpen = false"
	>
		<template #content>
			<div v-if="job" ref="jobView" class="d-flex flex-column ga-4">
				<div data-testid="board-import-job-status" :data-status="job.status" aria-live="polite">
					<ErrorAlert v-if="job.status === BoardImportJobStatus.FAILED" data-testid="board-import-failure">
						{{ failureMessage }}
					</ErrorAlert>
					<template v-else>{{ t(`feature-board-import.dialog.status.${job.status}`) }}</template>
				</div>
				<template v-if="isPending">
					<div>
						<VProgressLinear
							:model-value="progressPercent"
							:indeterminate="progressPercent === undefined"
							:aria-label="t('feature-board-import.job.progressLabel', { title: jobTitle })"
							color="primary"
							height="6"
							rounded
							data-testid="board-import-progress"
						/>
						<div v-if="cardCount" class="board-import-count text-body-2" data-testid="board-import-card-count">
							{{ cardCount }}
						</div>
					</div>
					<InfoAlert data-testid="board-import-close-hint">
						{{ t("feature-board-import.dialog.closeHint") }}
					</InfoAlert>
				</template>
			</div>
			<div v-else class="d-flex flex-column">
				<fieldset
					ref="sourceGroup"
					class="plain-fieldset mb-4"
					:aria-describedby="sourceErrorId"
					data-testid="board-import-source"
					@keydown.shift.tab="onSourceShiftTab"
				>
					<legend class="mb-2">{{ t("feature-board-import.dialog.source.label") }}</legend>
					<div class="d-flex ga-2">
						<label
							v-for="value in enabledSources"
							:key="value"
							class="source-option"
							:data-testid="`board-import-source-${value}`"
						>
							<input
								type="radio"
								class="source-option-input"
								:name="sourceGroupName"
								:value="value"
								:checked="source === value"
								@change="onSourceSelected(value)"
							/>
							<span class="source-option-label rounded">{{ BOARD_IMPORT_SOURCE_LABELS[value] }}</span>
						</label>
					</div>
					<div
						:id="sourceErrorId"
						role="alert"
						class="text-error text-caption"
						:class="{ 'mt-1': sourceErrorMessages.length }"
						data-testid="board-import-source-error"
					>
						<div v-for="(message, index) in sourceErrorMessages" :key="index">{{ message }}</div>
					</div>
				</fieldset>
				<div class="d-sr-only" aria-live="polite" data-testid="board-import-source-detected">
					{{ sourceAnnouncement }}
				</div>
				<fieldset v-if="isFileSourceSelected" class="plain-fieldset">
					<legend class="mb-1">{{ t("feature-board-import.dialog.file") }}</legend>
					<InfoAlert v-if="isEdumapsLinkNoticeShown" class="mb-2" data-testid="board-import-edumaps-link-notice">
						{{ t("feature-board-import.dialog.edumapsLinkNotice") }}
					</InfoAlert>
					<BoardImportFileArea
						v-model="file"
						accept=".json,application/json"
						:hint="fileHint"
						:error-messages="fileErrorMessages"
						data-testid="board-import-file"
					/>
				</fieldset>
				<VTextField
					v-else
					v-model="link"
					:label="t('feature-board-import.dialog.link')"
					:error-messages="linkErrorMessages"
					hide-details="auto"
					placeholder="https://"
					inputmode="url"
					autocomplete="off"
					spellcheck="false"
					:autofocus="isLinkAutofocused"
					data-testid="board-import-link"
					@keydown.enter.prevent="onEnter"
				/>
				<BoardImportSourcePreview
					:is-checking="isChecking || isLinkCheckPending"
					:board="previewBoard"
					:is-not-checked="isCheckSkipped"
				/>
				<div class="mt-3">
					<button
						type="button"
						class="help-toggle d-inline-flex align-center text-primary-darken-1 font-weight-bold text-body-2"
						:aria-expanded="isHelpOpen"
						:aria-controls="helpId"
						data-testid="board-import-help-toggle"
						@click="isHelpOpen = !isHelpOpen"
					>
						{{ helpTitle }}
						<VIcon :icon="isHelpOpen ? mdiChevronUp : mdiChevronDown" size="18" aria-hidden="true" />
					</button>
					<VExpandTransition>
						<div v-show="isHelpOpen" :id="helpId" data-testid="board-import-help">
							<ol class="help-steps bg-surface-light rounded text-body-2 mt-1 py-2 pr-4">
								<li v-for="(step, index) in helpSteps" :key="index">{{ step }}</li>
							</ol>
						</div>
					</VExpandTransition>
				</div>
				<InfoAlert class="mt-4" data-testid="board-import-good-to-know">
					<div class="font-weight-bold">{{ t("feature-board-import.dialog.goodToKnow.title") }}</div>
					<ul class="pl-4 text-body-2">
						<li v-for="key in GOOD_TO_KNOW_KEYS" :key="key">{{ t(key) }}</li>
					</ul>
				</InfoAlert>
			</div>
			<ErrorAlert v-if="isGeneralErrorShown" class="mt-4" data-testid="board-import-error">
				<template v-if="backendErrorMessages.length">
					<div v-for="(message, index) in backendErrorMessages" :key="index">{{ message }}</div>
				</template>
				<template v-else>{{ t("feature-board-import.dialog.error") }}</template>
			</ErrorAlert>
		</template>
		<template v-if="job" #actions>
			<SvsDialogBtnCancel
				text-lang-key="feature-board-import.dialog.startAnother"
				data-testid="board-import-start-another"
				@click="resetForm"
			/>
			<SvsDialogBtnConfirm
				text-lang-key="common.labels.close"
				data-testid="board-import-dialog-cancel"
				@click="isOpen = false"
			/>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import {
	type BoardImportErrorField,
	MAX_FILE_SIZE_BYTES,
	useBoardImportMessages,
} from "./board-import-messages.composable";
import { getBoardImportProgressPercent } from "./board-import-progress";
import {
	BOARD_IMPORT_SOURCE_LABELS,
	BoardImportSource,
	isFileSource,
	parseBoardImportSource,
} from "./board-import-source";
import { useBoardImportSources } from "./board-import-sources.composable";
import BoardImportFileArea from "./BoardImportFileArea.vue";
import BoardImportSourcePreview from "./BoardImportSourcePreview.vue";
import { formatBytes } from "@/utils/fileSize";
import { useUid } from "@/utils/uid";
import { BoardImportJobStatus, BoardImportSourceCheckStatus, BoardImportTargetType } from "@api-board-import";
import {
	isBoardImportJobOpen,
	useBoardImportJob,
	useBoardImportJobsStore,
	useBoardImportSourceCheck,
} from "@data-board-import";
import { mdiChevronDown, mdiChevronUp } from "@icons/material";
import { ErrorAlert, InfoAlert } from "@ui-alert";
import { SvsDialog, SvsDialogBtnCancel, SvsDialogBtnConfirm } from "@ui-dialog";
import { useDebounceFn, useEventListener } from "@vueuse/core";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const PREFERRED_SOURCE = BoardImportSource.TASKCARDS;
const HELP_STEP_COUNT = 4;
const LINK_CHECK_DEBOUNCE_MS = 500;
const VALIDATION_ERROR_TYPE = "API_VALIDATION_ERROR";
const LINK_INVALID_ERROR_TYPE = "BOARD_IMPORT_LINK_INVALID";
const GOOD_TO_KNOW_KEYS = ["duration", "original", "draft", "limits", "background"].map(
	(name) => `feature-board-import.dialog.goodToKnow.${name}`
);

const props = defineProps<{
	targetType: BoardImportTargetType;
	targetId: string;
}>();

const isOpen = defineModel({ type: Boolean, default: false });

const { t } = useI18n();
const { uid } = useUid();
const { job, hasError, errorMessages, errorType, isStarting, startImport, startFileImport, reset } =
	useBoardImportJob();
const {
	getFailureMessage,
	getErrorMessage,
	getErrorField,
	getCheckStatusError,
	getFileTooLargeMessage,
	getJobTitle,
	getSourceLabel,
	getCardCount,
} = useBoardImportMessages();
const {
	result: checkResult,
	isChecking,
	errorType: checkErrorType,
	isNotChecked,
	checkLink,
	checkFile,
	reset: resetCheck,
} = useBoardImportSourceCheck();

const { enabledSources } = useBoardImportSources();
const isSourceEnabled = (value: BoardImportSource): boolean => enabledSources.value.includes(value);
const defaultSource = computed(() =>
	isSourceEnabled(PREFERRED_SOURCE) ? PREFERRED_SOURCE : (enabledSources.value[0] ?? PREFERRED_SOURCE)
);

const jobTitle = computed(() => (job.value ? getJobTitle(job.value) : ""));
const dialogTitle = computed(() => jobTitle.value || "feature-board-import.title");

const source = ref(defaultSource.value);
const isFileSourceSelected = computed(() => isFileSource(source.value));
const sourceGroup = ref<HTMLElement>();
const sourceGroupName = `board-import-source-${uid.value}`;
const sourceErrorId = `board-import-source-error-${uid.value}`;
// The source that a link of the user selected. A selection by the user removes it.
const detectedSource = ref<BoardImportSource>();
const isEdumapsLinkNoticeShown = computed(() => !!detectedSource.value && isFileSource(detectedSource.value));
const sourceAnnouncement = computed(() => {
	if (!detectedSource.value || isFileSource(detectedSource.value)) return "";

	return t("feature-board-import.dialog.source.detected", { source: BOARD_IMPORT_SOURCE_LABELS[detectedSource.value] });
});

const link = ref("");
// The link field mounts again when the user selects a link source, and must not take the focus from the radios then.
const isLinkAutofocused = ref(true);
const trimmedLink = computed(() => link.value.trim());

const file = ref<File | null>(null);
const fileHint = computed(() =>
	t("feature-board-import.dialog.fileArea.hint", { maxSize: formatBytes(MAX_FILE_SIZE_BYTES) })
);
const isFileTooLarge = computed(() => !!file.value && file.value.size > MAX_FILE_SIZE_BYTES);
const isReadingFile = ref(false);
const isFileUnreadable = ref(false);
const fileContent = ref<string>();

// The link changed and its check has not started yet.
const isLinkCheckPending = ref(false);
// The input that the last check started for. The same input is not checked twice.
const checkedInput = ref<{ kind: "file" | "link"; source: BoardImportSource; input: string }>();
const isLinkSourceDisabled = computed(() => {
	if (checkedInput.value?.kind !== "link" || isChecking.value) return false;
	const answerSource = parseBoardImportSource(checkResult.value?.sourceType ?? "");

	return !!answerSource && !isSourceEnabled(answerSource);
});

// An answer that the dialog cannot show at a visible field counts as "not checked".
const isAnswerUnhandled = computed(() => {
	const answer = checkResult.value;
	if (!answer || answer.status === BoardImportSourceCheckStatus.READABLE || checkError.value) return false;

	return !(answer.status === BoardImportSourceCheckStatus.FILE_REQUIRED && parseBoardImportSource(answer.sourceType));
});
const isCheckSkipped = computed(
	() =>
		!isChecking.value &&
		(isNotChecked.value || (!!checkErrorType.value && !checkError.value) || isAnswerUnhandled.value)
);
const isCheckPassed = computed(
	() =>
		!isChecking.value &&
		(isCheckSkipped.value ||
			(!checkErrorType.value && checkResult.value?.status === BoardImportSourceCheckStatus.READABLE))
);
const previewBoard = computed(() =>
	!isChecking.value && checkResult.value?.status === BoardImportSourceCheckStatus.READABLE
		? checkResult.value.board
		: undefined
);

const isHelpOpen = ref(false);
const helpId = `board-import-help-${uid.value}`;
const helpTitle = computed(() =>
	t(`feature-board-import.dialog.help.${isFileSourceSelected.value ? "exportTitle" : "shareTitle"}`, {
		source: BOARD_IMPORT_SOURCE_LABELS[source.value],
	})
);
const helpSteps = computed(() =>
	Array.from({ length: HELP_STEP_COUNT }, (_, index) =>
		t(`feature-board-import.dialog.help.${source.value}.step${index + 1}`)
	)
);

// An error of the last start is not valid for a changed input.
const isStartErrorOutdated = ref(false);

const backendErrorMessages = computed(() => {
	const message = getErrorMessage(errorType.value);

	return message ? [message] : errorMessages.value;
});

// An error of a field that the selected source does not show goes below the form.
const isFieldShown = (field: BoardImportErrorField): boolean =>
	field === "source" || (field === "file") === isFileSourceSelected.value;

const startError = computed(() => {
	if (job.value || !hasError.value || isStartErrorOutdated.value) return undefined;

	const field = getErrorField(errorType.value);

	return {
		field: field && isFieldShown(field) ? field : undefined,
		messages: backendErrorMessages.value,
	};
});

const checkError = computed(() => {
	if (isChecking.value) return undefined;

	const status = checkResult.value?.status;
	if (status) {
		const error = getCheckStatusError(status, getSourceLabel(checkResult.value?.sourceType ?? ""));

		return error && isFieldShown(error.field) ? error : undefined;
	}

	const isLinkCheck = checkedInput.value?.kind === "link";
	// The server rejects a link that is no https URL with a general validation error.
	const type =
		isLinkCheck && checkErrorType.value === VALIDATION_ERROR_TYPE ? LINK_INVALID_ERROR_TYPE : checkErrorType.value;
	const message = getErrorMessage(type);
	const errorField = getErrorField(type);
	// An error of the source that comes from a link belongs to the link field.
	const field = isLinkCheck && errorField === "source" ? "link" : errorField;

	return message && field && isFieldShown(field) ? { field, message } : undefined;
});

const getFieldErrors = (field: BoardImportErrorField): string[] => [
	...(checkError.value?.field === field ? [checkError.value.message] : []),
	...(startError.value?.field === field ? startError.value.messages : []),
];

const sourceErrorMessages = computed(() => getFieldErrors("source"));

const linkErrorMessages = computed(() =>
	isLinkSourceDisabled.value ? [t("feature-board-import.dialog.linkRejected.sourceDisabled")] : getFieldErrors("link")
);

const fileErrorMessages = computed(() => {
	if (isFileTooLarge.value) return [getFileTooLargeMessage()];
	if (isFileUnreadable.value) return [t("feature-board-import.dialog.fileUnreadable")];

	return getFieldErrors("file");
});

const isGeneralErrorShown = computed(() =>
	job.value ? hasError.value : !!startError.value && !startError.value.field
);

const isStartDisabled = computed(() => {
	const isInputUnusable = isFileSourceSelected.value
		? !file.value || isFileTooLarge.value
		: !trimmedLink.value || isLinkSourceDisabled.value;

	return isInputUnusable || isStarting.value || isReadingFile.value || !isCheckPassed.value;
});

watch(source, () => {
	isHelpOpen.value = false;
});

const checkCurrentInput = async (): Promise<void> => {
	const isFile = isFileSourceSelected.value;
	const input = isFile ? fileContent.value : trimmedLink.value;
	if (input === undefined || (!isFile && !input)) return;

	const kind = isFile ? "file" : "link";
	const last = checkedInput.value;
	if (last?.kind === kind && last.source === source.value && last.input === input) return;

	checkedInput.value = { kind, source: source.value, input };
	if (isFile) await checkFile(source.value, input);
	else await checkLink(input);
};

const clearCheck = (): void => {
	checkedInput.value = undefined;
	isLinkCheckPending.value = false;
	resetCheck();
};

// The switches can load after the dialog.
watch(enabledSources, () => {
	if (!isSourceEnabled(source.value)) source.value = defaultSource.value;
});

// The link and the file stay when the source changes. The start uses only the input of the selected source.
const selectSource = (selectedSource: BoardImportSource): void => {
	source.value = selectedSource;
	isStartErrorOutdated.value = true;
};

const onSourceSelected = (selectedSource: BoardImportSource): void => {
	detectedSource.value = undefined;
	isLinkAutofocused.value = false;
	selectSource(selectedSource);
	clearCheck();
	checkCurrentInput();
};

// The focus trap of the dialog goes to the last element only from the first radio. The focus is on the selected radio.
const onSourceShiftTab = (event: KeyboardEvent): void => {
	const dialog = (event.currentTarget as HTMLElement).closest(".v-overlay__content");
	const lastElement = [...(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])].at(-1);
	if (!lastElement) return;

	event.preventDefault();
	lastElement.focus();
};

const focusSelectedSource = async (): Promise<void> => {
	await nextTick();
	sourceGroup.value?.querySelector<HTMLInputElement>("input:checked")?.focus();
};

const checkCurrentInputDebounced = useDebounceFn(async (): Promise<void> => {
	isLinkCheckPending.value = false;
	await checkCurrentInput();
}, LINK_CHECK_DEBOUNCE_MS);

watch(trimmedLink, () => {
	isStartErrorOutdated.value = true;
	clearCheck();
	isLinkCheckPending.value = !!trimmedLink.value && !isFileSourceSelected.value;
	checkCurrentInputDebounced();
	// An Edumaps link clears the field itself, so its notice must stay when the field becomes empty.
	if (detectedSource.value && !isFileSource(detectedSource.value)) detectedSource.value = undefined;
});

watch(checkResult, async (value) => {
	if (!value) return;

	const answerSource = parseBoardImportSource(value.sourceType);
	// A link does not select a source that is off.
	if (!answerSource || !isSourceEnabled(answerSource)) return;

	const isFileRequired =
		value.status === BoardImportSourceCheckStatus.FILE_REQUIRED ||
		(!isFileSourceSelected.value && isFileSource(answerSource));
	if (isFileRequired) {
		detectedSource.value = answerSource;
		// A file source cannot use the link. The link field leaves the page, so the focus moves to the selected source.
		link.value = "";
		selectSource(answerSource);
		focusSelectedSource();
		// The change of the link resets the check. A file that the dialog already has needs its own check.
		await nextTick();
		checkCurrentInput();
	} else if (answerSource !== source.value) {
		detectedSource.value = answerSource;
		source.value = answerSource;
	}
});

// A change of the source closes the help in the same update, so this watcher runs after it.
watch(
	() => checkResult.value?.status,
	(status) => {
		if (status === BoardImportSourceCheckStatus.BOARD_NOT_SHARED) isHelpOpen.value = true;
	},
	{ flush: "post" }
);

const readAndCheckFile = async (selectedFile: File): Promise<void> => {
	isReadingFile.value = true;
	let content: string;
	try {
		content = await selectedFile.text();
	} catch {
		isFileUnreadable.value = file.value === selectedFile;
		return;
	} finally {
		if (file.value === selectedFile) isReadingFile.value = false;
	}

	// The dialog was closed or another file was selected while the file was read.
	if (file.value !== selectedFile) return;

	fileContent.value = content;
	await checkCurrentInput();
};

// A read that never ends must not block the dialog after another file is selected or the dialog is closed.
watch(file, (value) => {
	if (value) detectedSource.value = undefined;
	isStartErrorOutdated.value = true;
	isFileUnreadable.value = false;
	isReadingFile.value = false;
	fileContent.value = undefined;
	clearCheck();
	if (value && !isFileTooLarge.value) readAndCheckFile(value);
});

const onConfirm = async (): Promise<void> => {
	isStartErrorOutdated.value = false;
	if (isFileSourceSelected.value) {
		if (fileContent.value === undefined) return;

		await startFileImport(source.value, fileContent.value, props.targetType, props.targetId);
	} else {
		await startImport(trimmedLink.value, props.targetType, props.targetId);
	}
};

// The user can share the board in another tab, so the same link gets a new check.
const checkAgainWhenNotShared = (): void => {
	if (checkResult.value?.status !== BoardImportSourceCheckStatus.BOARD_NOT_SHARED || isChecking.value) return;

	checkedInput.value = undefined;
	checkCurrentInput();
};

useEventListener(window, "focus", () => {
	if (isOpen.value) checkAgainWhenNotShared();
});

const onEnter = (): void => {
	if (isStartDisabled.value) checkAgainWhenNotShared();
	else onConfirm();
};

const jobView = ref<HTMLElement>();

// The form leaves the page when the job starts, so the focus moves to the button that closes the dialog.
watch(job, async (value, oldValue) => {
	if (!value || oldValue) return;

	await nextTick();
	jobView.value
		?.closest(".v-overlay__content")
		?.querySelector<HTMLElement>("[data-testid='board-import-dialog-cancel']")
		?.focus();
});

const isPending = computed(() => !hasError.value && !!job.value && isBoardImportJobOpen(job.value));

const progressPercent = computed(() => getBoardImportProgressPercent(job.value));
const cardCount = computed(() => getCardCount(job.value));

const failureMessage = computed(() => getFailureMessage(job.value?.failureReason));

const boardImportJobsStore = useBoardImportJobsStore();

// The report takes the place of this dialog when the import finishes while the user waits.
watch(
	() => job.value?.status,
	(status) => {
		if (!job.value || status !== BoardImportJobStatus.FINISHED || !isOpen.value) return;

		boardImportJobsStore.showReport(job.value);
		isOpen.value = false;
	},
	{ immediate: true }
);

const resetForm = (): void => {
	source.value = defaultSource.value;
	link.value = "";
	file.value = null;
	isHelpOpen.value = false;
	detectedSource.value = undefined;
	isLinkAutofocused.value = true;
	fileContent.value = undefined;
	clearCheck();
	reset();
};

watch(isOpen, (open) => {
	if (!open) resetForm();
});

// A file source gets only the source, because the job does not keep the file.
boardImportJobsStore.onNewImportRequested((failedJob) => {
	resetForm();
	const failedSource = Object.values(BoardImportSource).find((value) => value === failedJob.sourceType);
	if (failedSource && isSourceEnabled(failedSource)) source.value = failedSource;
	// The link of a source that is off stays, so that the form says why the import cannot start.
	link.value = failedJob.sourceLink ?? "";
	isOpen.value = true;
});
</script>

<style scoped>
.board-import-count {
	margin-top: 6px;
}

.plain-fieldset {
	border: none;
	min-width: 0;
}

.source-option {
	flex: 1;
	position: relative;
}

.source-option-input {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	margin: 0;
	opacity: 0;
	cursor: pointer;
}

.source-option-label {
	display: block;
	padding: 8px 4px;
	text-align: center;
	font-weight: 700;
	box-shadow: inset 0 0 0 1px rgba(var(--v-theme-on-surface), 0.3);
	pointer-events: none;
}

.source-option-input:hover:not(:checked) + .source-option-label {
	background-color: rgb(var(--v-theme-surface-light));
}

.source-option-input:checked + .source-option-label {
	background-color: rgb(var(--v-theme-primary-lighten));
	box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-primary-darken-1));
}

.source-option-input:focus-visible + .source-option-label {
	outline: 2px solid rgb(var(--v-theme-primary));
	outline-offset: 2px;
}

.help-toggle {
	gap: 2px;
	text-align: start;
	text-decoration: underline;
}

.help-toggle:focus-visible {
	outline: 2px solid rgb(var(--v-theme-primary));
	outline-offset: 2px;
}

.help-steps {
	padding-left: 32px;
}
</style>

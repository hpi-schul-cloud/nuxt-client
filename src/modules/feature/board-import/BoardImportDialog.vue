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
			<div v-if="job" class="d-flex flex-column ga-4">
				<div data-testid="board-import-job-status" :data-status="job.status" aria-live="polite">
					<ErrorAlert v-if="job.status === BoardImportJobStatus.FAILED" data-testid="board-import-failure">
						{{ failureMessage }}
					</ErrorAlert>
					<template v-else>{{ t(`feature-board-import.dialog.status.${job.status}`) }}</template>
				</div>
				<template v-if="isPending">
					<BoardImportJobProgress :job="job" />
					<InfoAlert data-testid="board-import-close-hint">
						{{ t("feature-board-import.dialog.closeHint") }}
					</InfoAlert>
				</template>
			</div>
			<div v-else class="d-flex flex-column">
				<BoardImportSourceSelect
					ref="sourceSelect"
					class="mb-4"
					:model-value="source"
					:sources="enabledSources"
					:error-messages="sourceErrorMessages"
					@update:model-value="onSourceSelected"
					@keydown.shift.tab="onSourceShiftTab"
				/>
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
				<BoardImportSourcePreview :is-checking="isChecking" :board="previewBoard" :is-not-checked="isCheckSkipped" />
				<BoardImportHelp v-model:is-open="isHelpOpen" class="mt-3" :source="source" />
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
				ref="closeButton"
				text-lang-key="common.labels.close"
				data-testid="board-import-dialog-cancel"
				@click="isOpen = false"
			/>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { useBoardImportInputCheck } from "./board-import-input-check.composable";
import {
	type BoardImportErrorField,
	MAX_FILE_SIZE_BYTES,
	useBoardImportMessages,
} from "./board-import-messages.composable";
import {
	BOARD_IMPORT_SOURCE_LABELS,
	BoardImportSource,
	isFileSource,
	parseBoardImportSource,
} from "./board-import-source";
import { useBoardImportSources } from "./board-import-sources.composable";
import BoardImportFileArea from "./BoardImportFileArea.vue";
import BoardImportHelp from "./BoardImportHelp.vue";
import BoardImportJobProgress from "./BoardImportJobProgress.vue";
import BoardImportSourcePreview from "./BoardImportSourcePreview.vue";
import BoardImportSourceSelect from "./BoardImportSourceSelect.vue";
import { formatBytes } from "@/utils/fileSize";
import { BoardImportJobStatus, BoardImportSourceCheckStatus, BoardImportTargetType } from "@api-board-import";
import { isBoardImportJobOpen, useBoardImportJob, useBoardImportJobsStore } from "@data-board-import";
import { ErrorAlert, InfoAlert } from "@ui-alert";
import { SvsDialog, SvsDialogBtnCancel, SvsDialogBtnConfirm } from "@ui-dialog";
import { useEventListener } from "@vueuse/core";
import { type ComponentPublicInstance, computed, nextTick, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

const PREFERRED_SOURCE = BoardImportSource.TASKCARDS;
const GOOD_TO_KNOW_KEYS = ["duration", "original", "draft", "limits", "background"].map(
	(name) => `feature-board-import.dialog.goodToKnow.${name}`
);

const props = defineProps<{
	targetType: BoardImportTargetType;
	targetId: string;
}>();

const isOpen = defineModel({ type: Boolean, default: false });

const { t } = useI18n();
const { job, hasError, errorMessages, errorType, isStarting, startImport, startFileImport, reset } =
	useBoardImportJob();
const { getFailureMessage, getErrorMessage, getErrorField, getFileTooLargeMessage, getJobTitle } =
	useBoardImportMessages();

const { enabledSources } = useBoardImportSources();
const isSourceEnabled = (value: BoardImportSource): boolean => enabledSources.value.includes(value);
const defaultSource = computed(() =>
	isSourceEnabled(PREFERRED_SOURCE) ? PREFERRED_SOURCE : (enabledSources.value[0] ?? PREFERRED_SOURCE)
);

const dialogTitle = computed(() => (job.value ? getJobTitle(job.value) : "feature-board-import.title"));

const source = ref(defaultSource.value);
const isFileSourceSelected = computed(() => isFileSource(source.value));
const sourceSelect = useTemplateRef("sourceSelect");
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

const {
	result: checkResult,
	isChecking,
	isPassed: isCheckPassed,
	isSkipped: isCheckSkipped,
	previewBoard,
	fieldError: checkError,
	isLinkSourceDisabled,
	isFieldShown,
	checkInput,
	checkChangedLink,
	checkAgainWhenNotShared,
	clear: clearCheck,
} = useBoardImportInputCheck({ source, link: trimmedLink, fileContent, isSourceEnabled });

const isHelpOpen = ref(false);

// An error of the last start is not valid for a changed input.
const isStartErrorOutdated = ref(false);

const backendErrorMessages = computed(() => {
	const message = getErrorMessage(errorType.value);

	return message ? [message] : errorMessages.value;
});

// An error of a field that the selected source does not show goes below the form.
const startError = computed(() => {
	if (job.value || !hasError.value || isStartErrorOutdated.value) return undefined;

	const field = getErrorField(errorType.value);

	return {
		field: field && isFieldShown(field) ? field : undefined,
		messages: backendErrorMessages.value,
	};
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
	checkInput();
};

// The focus trap of the dialog goes to the last element only from the first radio. The focus is on the selected radio.
const onSourceShiftTab = (event: KeyboardEvent): void => {
	const dialog = (event.currentTarget as HTMLElement).closest(".v-overlay__content");
	const lastElement = [...(dialog?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])].at(-1);
	if (!lastElement) return;

	event.preventDefault();
	lastElement.focus();
};

watch(trimmedLink, () => {
	isStartErrorOutdated.value = true;
	checkChangedLink();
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
		sourceSelect.value?.focusSelected();
		// The change of the link resets the check. A file that the dialog already has needs its own check.
		await nextTick();
		checkInput();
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
	await checkInput();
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

useEventListener(window, "focus", () => {
	if (isOpen.value) checkAgainWhenNotShared();
});

const onEnter = (): void => {
	if (isStartDisabled.value) checkAgainWhenNotShared();
	else onConfirm();
};

const closeButton = useTemplateRef<ComponentPublicInstance>("closeButton");

// The form leaves the page when the job starts, so the focus moves to the button that closes the dialog.
watch(job, async (value, oldValue) => {
	if (!value || oldValue) return;

	await nextTick();
	closeButton.value?.$el.focus();
});

const isPending = computed(() => !hasError.value && !!job.value && isBoardImportJobOpen(job.value));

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
	const failedSource = parseBoardImportSource(failedJob.sourceType);
	if (failedSource && isSourceEnabled(failedSource)) source.value = failedSource;
	// The link of a source that is off stays, so that the form says why the import cannot start.
	link.value = failedJob.sourceLink ?? "";
	isOpen.value = true;
});
</script>

<style scoped>
.plain-fieldset {
	border: none;
	min-width: 0;
}
</style>

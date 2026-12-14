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
	detectBoardImportSource,
	isFileSource,
} from "./board-import-source";
import { useBoardImportSources } from "./board-import-sources.composable";
import BoardImportFileArea from "./BoardImportFileArea.vue";
import { formatBytes } from "@/utils/fileSize";
import { useUid } from "@/utils/uid";
import { BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { isBoardImportJobOpen, useBoardImportJob, useBoardImportJobsStore } from "@data-board-import";
import { mdiChevronDown, mdiChevronUp } from "@icons/material";
import { ErrorAlert, InfoAlert } from "@ui-alert";
import { SvsDialog, SvsDialogBtnCancel, SvsDialogBtnConfirm } from "@ui-dialog";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const PREFERRED_SOURCE = BoardImportSource.TASKCARDS;
const HELP_STEP_COUNT = 4;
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
const { getFailureMessage, getErrorMessage, getErrorField, getFileTooLargeMessage, getJobTitle, getCardCount } =
	useBoardImportMessages();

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
const linkSource = computed(() => detectBoardImportSource(link.value));
const isLinkSourceDisabled = computed(() => !!linkSource.value && !isSourceEnabled(linkSource.value));
const isLinkSourceMismatchShown = ref(false);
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

const getFieldErrors = (field: BoardImportErrorField): string[] =>
	startError.value?.field === field ? startError.value.messages : [];

const sourceErrorMessages = computed(() => getFieldErrors("source"));

const linkErrorMessages = computed(() => {
	if (isLinkSourceDisabled.value) return [t("feature-board-import.dialog.linkRejected.sourceDisabled")];
	if (isLinkSourceMismatchShown.value && linkSource.value) {
		return [
			t("feature-board-import.dialog.linkOfOtherSource", { source: BOARD_IMPORT_SOURCE_LABELS[linkSource.value] }),
		];
	}

	return getFieldErrors("link");
});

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

	return isInputUnusable || isStarting.value || isReadingFile.value;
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
	isLinkSourceMismatchShown.value = false;
};

const onSourceSelected = (selectedSource: BoardImportSource): void => {
	detectedSource.value = undefined;
	isLinkAutofocused.value = false;
	selectSource(selectedSource);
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

watch(link, () => {
	isStartErrorOutdated.value = true;
	isLinkSourceMismatchShown.value = false;

	// A link does not select a source that is off.
	const detected = isLinkSourceDisabled.value ? undefined : linkSource.value;
	// An Edumaps link clears the field itself, so its notice must stay when the field becomes empty.
	if (!detected && detectedSource.value && !isFileSource(detectedSource.value)) detectedSource.value = undefined;
	if (!detected || detected === source.value) return;

	detectedSource.value = detected;
	if (isFileSource(detected)) {
		// A file source cannot use the link. The link field leaves the page, so the focus moves to the selected source.
		link.value = "";
		selectSource(detected);
		focusSelectedSource();
	} else {
		source.value = detected;
	}
});

// A read that never ends must not block the dialog after another file is selected or the dialog is closed.
watch(file, (value) => {
	if (value) detectedSource.value = undefined;
	isStartErrorOutdated.value = true;
	isFileUnreadable.value = false;
	isReadingFile.value = false;
});

const startLinkImport = async (): Promise<void> => {
	// The server takes the source from the link, so the link must belong to the selected source.
	if (linkSource.value && linkSource.value !== source.value) {
		isLinkSourceMismatchShown.value = true;
		return;
	}

	isStartErrorOutdated.value = false;
	await startImport(trimmedLink.value, props.targetType, props.targetId);
};

const onConfirm = async (): Promise<void> => {
	const selectedFile = file.value;
	if (!isFileSourceSelected.value || !selectedFile) {
		await startLinkImport();
		return;
	}

	isFileUnreadable.value = false;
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

	isStartErrorOutdated.value = false;
	await startFileImport(source.value, content, props.targetType, props.targetId);
};

const onEnter = (): void => {
	if (!isStartDisabled.value) onConfirm();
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
	isLinkSourceMismatchShown.value = false;
	isLinkAutofocused.value = true;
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

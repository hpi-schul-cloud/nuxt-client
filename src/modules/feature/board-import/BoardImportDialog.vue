<template>
	<SvsDialog
		v-model="isOpen"
		title="feature-board-import.title"
		data-testid="board-import-dialog"
		confirm-btn-lang-key="feature-board-import.dialog.start"
		:cancel-btn-lang-key="job ? 'common.labels.close' : 'common.actions.cancel'"
		:max-width="560"
		is-open-state-managed-externally
		:is-loading="isStarting || isReadingFile"
		:no-confirm="!!job"
		:confirm-btn-disabled="isStartDisabled"
		@confirm="onConfirm"
		@cancel="isOpen = false"
	>
		<template #content>
			<div v-if="job" ref="jobView" class="d-flex flex-column ga-4">
				<div class="d-flex align-center ga-3">
					<span>{{ t("common.labels.status") }}</span>
					<VChip :color="statusColor" variant="flat" size="small" data-testid="board-import-job-status">
						{{ job.status }}
					</VChip>
				</div>
				<VProgressLinear
					v-if="isPending"
					:model-value="progressPercent"
					:indeterminate="progressPercent === undefined"
					color="primary"
					data-testid="board-import-progress"
				/>
				<div v-if="job.progress?.total" aria-live="polite" data-testid="board-import-progress-count">
					{{ t("feature-board-import.dialog.progress", { ...job.progress }) }}
				</div>
				<ErrorAlert v-if="job.status === BoardImportJobStatus.FAILED" data-testid="board-import-failure">
					{{ failureMessage }}
				</ErrorAlert>
				<div v-if="job.status === BoardImportJobStatus.FINISHED" data-testid="board-import-notes">
					<div class="font-weight-bold">{{ t("feature-board-import.dialog.notes.title") }}</div>
					<ul v-if="noteMessages.length" class="pl-6">
						<li v-for="(message, index) in noteMessages" :key="index" data-testid="board-import-note">
							{{ message }}
						</li>
					</ul>
					<div v-else data-testid="board-import-no-notes">{{ t("feature-board-import.dialog.notes.none") }}</div>
				</div>
				<div class="text-caption text-medium-emphasis">
					{{ t("feature-board-import.dialog.jobId") }}:
					<code data-testid="board-import-job-id">{{ job.id }}</code>
				</div>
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
	</SvsDialog>
</template>

<script setup lang="ts">
import {
	type BoardImportErrorField,
	MAX_FILE_SIZE_BYTES,
	useBoardImportMessages,
} from "./board-import-messages.composable";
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
import { useBoardImportJob } from "@data-board-import";
import { mdiChevronDown, mdiChevronUp } from "@icons/material";
import { ErrorAlert, InfoAlert } from "@ui-alert";
import { SvsDialog } from "@ui-dialog";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const PREFERRED_SOURCE = BoardImportSource.TASKCARDS;
const HELP_STEP_COUNT = 4;
const GOOD_TO_KNOW_KEYS = ["duration", "original", "limits", "background"].map(
	(name) => `feature-board-import.dialog.goodToKnow.${name}`
);

const props = defineProps<{
	targetType: BoardImportTargetType;
	targetId: string;
}>();

const emit = defineEmits<{
	imported: [];
}>();

const isOpen = defineModel({ type: Boolean, default: false });

const { t } = useI18n();
const { uid } = useUid();
const { job, hasError, errorMessages, errorType, isStarting, startImport, startFileImport, reset } =
	useBoardImportJob();
const { getFailureMessage, getNoteMessage, getErrorMessage, getErrorField, getFileTooLargeMessage } =
	useBoardImportMessages();

const { enabledSources } = useBoardImportSources();
const isSourceEnabled = (value: BoardImportSource): boolean => enabledSources.value.includes(value);
const defaultSource = computed(() =>
	isSourceEnabled(PREFERRED_SOURCE) ? PREFERRED_SOURCE : (enabledSources.value[0] ?? PREFERRED_SOURCE)
);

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

const statusColors: Record<BoardImportJobStatus, string> = {
	[BoardImportJobStatus.WAITING]: "info",
	[BoardImportJobStatus.RUNNING]: "info",
	[BoardImportJobStatus.FINISHED]: "success",
	[BoardImportJobStatus.FAILED]: "error",
};

const statusColor = computed(() => (job.value ? statusColors[job.value.status] : undefined));

const isPending = computed(
	() =>
		!hasError.value &&
		(job.value?.status === BoardImportJobStatus.WAITING || job.value?.status === BoardImportJobStatus.RUNNING)
);

// A plan without sections has no steps, so the bar has no value to show.
const progressPercent = computed(() => {
	const progress = job.value?.progress;
	if (!progress || progress.total === 0) return undefined;

	return Math.round((progress.imported / progress.total) * 100);
});

const failureMessage = computed(() => getFailureMessage(job.value?.failureReason));
const noteMessages = computed(() => (job.value?.notes ?? []).map(getNoteMessage));

watch(isOpen, (open) => {
	if (!open) {
		const isImported = job.value?.status === BoardImportJobStatus.FINISHED;
		source.value = defaultSource.value;
		link.value = "";
		file.value = null;
		isHelpOpen.value = false;
		detectedSource.value = undefined;
		isLinkSourceMismatchShown.value = false;
		isLinkAutofocused.value = true;
		reset();
		if (isImported) emit("imported");
	}
});
</script>

<style scoped>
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

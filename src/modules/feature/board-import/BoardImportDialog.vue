<template>
	<SvsDialog
		v-model="isOpen"
		title="feature-board-import.title"
		data-testid="board-import-dialog"
		confirm-btn-lang-key="common.actions.import"
		cancel-btn-lang-key="common.labels.close"
		is-open-state-managed-externally
		:is-loading="isStarting || isReadingFile"
		:no-confirm="!!job"
		:confirm-btn-disabled="(!trimmedLink && !file) || isFileTooLarge || isStarting || isReadingFile"
		@confirm="onConfirm"
		@cancel="isOpen = false"
	>
		<template #content>
			<template v-if="!job">
				<VTextField
					v-model="link"
					:label="t('feature-board-import.dialog.link')"
					:disabled="!!file"
					data-testid="board-import-link"
				/>
				<VFileInput
					v-model="file"
					:label="t('feature-board-import.dialog.file')"
					:error-messages="fileErrorMessages"
					accept=".json,application/json"
					data-testid="board-import-file"
				/>
			</template>
			<div v-else class="d-flex flex-column ga-4">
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
			<ErrorAlert v-if="hasError" class="mt-4" data-testid="board-import-error">
				<template v-if="startErrorMessages.length">
					<div v-for="(message, index) in startErrorMessages" :key="index">{{ message }}</div>
				</template>
				<template v-else>{{ t("feature-board-import.dialog.error") }}</template>
			</ErrorAlert>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { MAX_FILE_SIZE_BYTES, useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { useBoardImportJob } from "@data-board-import";
import { ErrorAlert } from "@ui-alert";
import { SvsDialog } from "@ui-dialog";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
	targetType: BoardImportTargetType;
	targetId: string;
}>();

const emit = defineEmits<{
	imported: [];
}>();

const isOpen = defineModel({ type: Boolean, default: false });

const { t } = useI18n();
const { job, hasError, errorMessages, errorType, isStarting, startImport, startFileImport, reset } =
	useBoardImportJob();
const { getFailureMessage, getNoteMessage, getErrorMessage, getFileTooLargeMessage } = useBoardImportMessages();

const link = ref("");
const trimmedLink = computed(() => link.value.trim());

const file = ref<File | null>(null);
const isFileTooLarge = computed(() => !!file.value && file.value.size > MAX_FILE_SIZE_BYTES);
const isReadingFile = ref(false);
const isFileUnreadable = ref(false);

const fileErrorMessages = computed(() => {
	if (isFileTooLarge.value) return [getFileTooLargeMessage()];
	if (isFileUnreadable.value) return [t("feature-board-import.dialog.fileUnreadable")];

	return [];
});

const startErrorMessages = computed(() => {
	const message = getErrorMessage(errorType.value);

	return message ? [message] : errorMessages.value;
});

// A read that never ends must not block the dialog after another file is selected or the dialog is closed.
watch(file, () => {
	isFileUnreadable.value = false;
	isReadingFile.value = false;
});

const onConfirm = async (): Promise<void> => {
	const selectedFile = file.value;
	if (!selectedFile) {
		await startImport(trimmedLink.value, props.targetType, props.targetId);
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

	await startFileImport("edumaps", content, props.targetType, props.targetId);
};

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
		link.value = "";
		file.value = null;
		reset();
		if (isImported) emit("imported");
	}
});
</script>

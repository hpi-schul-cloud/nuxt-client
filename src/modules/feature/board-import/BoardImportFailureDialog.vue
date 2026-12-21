<template>
	<SvsDialog
		:model-value="job !== undefined"
		:title="title"
		data-testid="board-import-failure-dialog"
		:max-width="560"
		is-open-state-managed-externally
		confirm-btn-lang-key="feature-board-import.job.startNew"
		cancel-btn-lang-key="common.labels.close"
		@confirm="onStartNew"
		@cancel="boardImportJobsStore.closeFailureDetails()"
		@update:model-value="(open: boolean) => !open && boardImportJobsStore.closeFailureDetails()"
	>
		<template #content>
			<ErrorAlert data-testid="board-import-failure-dialog-reason">
				{{ failureMessage }}
			</ErrorAlert>
			<p class="mt-4 mb-0" data-testid="board-import-failure-dialog-original">
				{{ t("feature-board-import.failureDialog.original") }}
			</p>
			<p v-if="shownJob?.boardId" class="mt-2 mb-0" data-testid="board-import-failure-dialog-incomplete-board">
				{{ t("feature-board-import.failureDialog.incompleteBoard") }}
			</p>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { useBoardImportMessages } from "./board-import-messages.composable";
import { useBoardImportShownJob } from "./board-import-shown-job.composable";
import { useBoardImportJobsStore } from "@data-board-import";
import { ErrorAlert } from "@ui-alert";
import { SvsDialog } from "@ui-dialog";
import { storeToRefs } from "pinia";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { getFailureMessage, getJobTitle } = useBoardImportMessages();
const boardImportJobsStore = useBoardImportJobsStore();
const { failureDetailsJob: job } = storeToRefs(boardImportJobsStore);

const shownJob = useBoardImportShownJob(job);

const title = computed(() =>
	shownJob.value ? t("feature-board-import.failureDialog.title", { title: getJobTitle(shownJob.value) }) : ""
);
const failureMessage = computed(() => getFailureMessage(shownJob.value?.failureReason));

const onStartNew = (): void => {
	if (job.value) boardImportJobsStore.startNewImport(job.value);
};
</script>

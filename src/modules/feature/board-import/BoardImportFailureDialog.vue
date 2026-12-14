<template>
	<SvsDialog
		:model-value="job !== undefined"
		:title="title"
		data-testid="board-import-failure-dialog"
		:max-width="560"
		is-open-state-managed-externally
		no-confirm
		cancel-btn-lang-key="common.labels.close"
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
import { BoardImportJobResponse } from "@api-board-import";
import { useBoardImportJobsStore } from "@data-board-import";
import { ErrorAlert } from "@ui-alert";
import { SvsDialog } from "@ui-dialog";
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { getFailureMessage, getJobTitle } = useBoardImportMessages();
const boardImportJobsStore = useBoardImportJobsStore();
const { failureDetailsJob: job } = storeToRefs(boardImportJobsStore);

// The dialog keeps the texts of the last job while it closes.
const shownJob = ref<BoardImportJobResponse>();
watch(
	job,
	(newJob) => {
		if (newJob) shownJob.value = newJob;
	},
	{ immediate: true }
);

const title = computed(() => (shownJob.value ? getJobTitle(shownJob.value) : ""));
const failureMessage = computed(() => getFailureMessage(shownJob.value?.failureReason));
</script>

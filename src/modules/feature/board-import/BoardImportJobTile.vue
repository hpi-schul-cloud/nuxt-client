<template>
	<VCard
		class="bg-white"
		:class="{ 'd-flex flex-column board-import-job-tile-failed': isFailed }"
		variant="outlined"
		:ripple="false"
		data-testid="board-import-job-tile"
		:data-status="job.status"
	>
		<VCardSubtitle
			class="mt-4"
			:class="{ 'd-flex align-center text-error font-weight-bold board-import-job-tile-failed-status': isFailed }"
			data-testid="board-import-job-tile-status"
		>
			<VIcon v-if="isFailed" size="14" class="mr-1" :icon="mdiAlert" />
			{{ t(`feature-board-import.job.status.${job.status}`) }}
		</VCardSubtitle>
		<VCardTitle class="board-import-job-tile-title" :class="{ 'flex-grow-1': isFailed }">
			<h2
				class="text-break text-body-1 font-weight-bold ma-0"
				:class="{ 'mr-8': isFailed }"
				data-testid="board-import-job-tile-title"
			>
				{{ title }}
			</h2>
		</VCardTitle>
		<template v-if="isFailed">
			<KebabMenu
				class="board-import-job-tile-menu"
				:aria-label="t('feature-board-import.job.menuLabel', { title })"
				data-testid="board-import-job-tile-menu"
			>
				<KebabMenuAction :icon="mdiEyeOffOutline" data-testid="board-import-job-tile-hide" @click="onHide">
					{{ t("feature-board-import.job.hide") }}
				</KebabMenuAction>
			</KebabMenu>
			<VCardActions
				class="flex-wrap"
				:class="{ 'justify-end pr-4': actionsAlign === 'end' }"
				data-testid="board-import-job-tile-actions"
			>
				<VBtn
					variant="text"
					color="primary"
					:aria-label="t('feature-board-import.job.detailsLabel', { title })"
					data-testid="board-import-job-tile-details"
					@click="boardImportJobsStore.showFailureDetails(job)"
				>
					{{ t("feature-board-import.job.details") }}
				</VBtn>
				<VBtn
					variant="text"
					color="primary"
					:aria-label="t('feature-board-import.job.startNewLabel', { title })"
					data-testid="board-import-job-tile-start-new"
					@click="boardImportJobsStore.startNewImport(job)"
				>
					{{ t("feature-board-import.job.startNew") }}
				</VBtn>
			</VCardActions>
		</template>
		<BoardImportJobProgress v-else class="px-4 pt-1 pb-4" :job="job" is-count-height-reserved />
	</VCard>
</template>

<script setup lang="ts">
import { useBoardImportMessages } from "./board-import-messages.composable";
import BoardImportJobProgress from "./BoardImportJobProgress.vue";
import { BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { notifyError } from "@data-app";
import { useBoardImportJobsStore } from "@data-board-import";
import { mdiAlert, mdiEyeOffOutline } from "@icons/material";
import { KebabMenu, KebabMenuAction } from "@ui-kebab-menu";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		job: BoardImportJobResponse;
		actionsAlign?: "start" | "end";
	}>(),
	{ actionsAlign: "end" }
);

const { t } = useI18n();
const { getJobTitle } = useBoardImportMessages();
const boardImportJobsStore = useBoardImportJobsStore();

const isFailed = computed(() => props.job.status === BoardImportJobStatus.FAILED);
const title = computed(() => getJobTitle(props.job));

const onHide = async (): Promise<void> => {
	try {
		await boardImportJobsStore.hideJob(props.job.id);
	} catch {
		notifyError(t("feature-board-import.job.hideFailed"));
	}
};
</script>

<style scoped>
.board-import-job-tile-title {
	line-height: 1.5;
	white-space: normal;
}

.board-import-job-tile-failed {
	border: 2px solid rgb(var(--v-theme-error));
}

.board-import-job-tile-failed-status {
	opacity: 1;
}

/* The class goes to the button in the menu, which a scoped selector does not reach without :deep. */
.board-import-job-tile-failed :deep(.board-import-job-tile-menu) {
	position: absolute;
	top: 0.25rem;
	right: 0.25rem;
	z-index: var(--z-elevated);
}
</style>

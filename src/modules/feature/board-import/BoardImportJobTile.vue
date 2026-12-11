<template>
	<VCard class="bg-white" variant="outlined" :ripple="false" data-testid="board-import-job-tile">
		<VCardSubtitle class="mt-4" data-testid="board-import-job-tile-status">
			{{ t(`feature-board-import.job.status.${job.status}`) }}
		</VCardSubtitle>
		<VCardTitle class="board-import-job-tile-title">
			<h2 class="text-break text-body-1 font-weight-bold ma-0" data-testid="board-import-job-tile-title">
				{{ title }}
			</h2>
		</VCardTitle>
		<div class="px-4 pb-4">
			<VProgressLinear
				class="mt-1"
				:model-value="progressPercent"
				:indeterminate="progressPercent === undefined"
				:aria-label="t('feature-board-import.job.progressLabel', { title })"
				color="primary"
				height="6"
				rounded
				data-testid="board-import-job-tile-progress"
			/>
			<div class="board-import-job-tile-count text-body-2" data-testid="board-import-job-tile-count">
				{{ cardCount }}
			</div>
		</div>
	</VCard>
</template>

<script setup lang="ts">
import { useBoardImportMessages } from "./board-import-messages.composable";
import { getBoardImportProgressPercent } from "./board-import-progress";
import { BoardImportJobResponse } from "@api-board-import";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
	job: BoardImportJobResponse;
}>();

const { t } = useI18n();
const { getJobTitle, getCardCount } = useBoardImportMessages();

const title = computed(() => getJobTitle(props.job));
const progressPercent = computed(() => getBoardImportProgressPercent(props.job));
const cardCount = computed(() => getCardCount(props.job));
</script>

<style scoped>
.board-import-job-tile-title {
	line-height: 1.5;
	white-space: normal;
}

/* The height stays reserved while the tile has no count, so the tile does not change its size. */
.board-import-job-tile-count {
	margin-top: 6px;
	min-height: 20px;
}
</style>

<template>
	<div>
		<VProgressLinear
			:model-value="progressPercent"
			:indeterminate="progressPercent === undefined"
			:aria-label="t('feature-board-import.job.progressLabel', { title })"
			color="primary"
			height="6"
			rounded
			data-testid="board-import-job-progress"
		/>
		<div
			v-if="cardCount || isCountHeightReserved"
			class="count text-body-2"
			:class="{ 'count-reserved': isCountHeightReserved }"
			data-testid="board-import-job-card-count"
		>
			{{ cardCount }}
		</div>
	</div>
</template>

<script setup lang="ts">
import { useBoardImportMessages } from "./board-import-messages.composable";
import { getBoardImportProgressPercent } from "./board-import-progress";
import { BoardImportJobResponse } from "@api-board-import";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{
	job: BoardImportJobResponse;
	// The height of the count stays reserved while the job has no count.
	isCountHeightReserved?: boolean;
}>();

const { t } = useI18n();
const { getJobTitle, getCardCount } = useBoardImportMessages();

const title = computed(() => getJobTitle(props.job));
const progressPercent = computed(() => getBoardImportProgressPercent(props.job));
const cardCount = computed(() => getCardCount(props.job));
</script>

<style scoped>
.count {
	margin-top: 6px;
}

.count-reserved {
	min-height: 20px;
}
</style>

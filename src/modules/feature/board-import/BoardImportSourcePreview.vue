<template>
	<div class="preview" aria-live="polite" data-testid="board-import-preview">
		<div v-if="isChecking" class="d-flex align-center ga-2 text-body-2" data-testid="board-import-preview-checking">
			<VProgressCircular indeterminate size="16" width="2" color="primary" aria-hidden="true" />
			{{ t("feature-board-import.dialog.check.checking") }}
		</div>
		<InfoAlert v-else-if="isNotChecked" data-testid="board-import-preview-not-checked">
			{{ t("feature-board-import.dialog.check.notChecked") }}
		</InfoAlert>
		<div v-else-if="board" class="text-body-2" data-testid="board-import-preview-board">
			<div
				v-if="board.title"
				class="board-title font-weight-bold"
				:title="board.title"
				data-testid="board-import-preview-title"
			>
				{{ board.title }}
			</div>
			<div data-testid="board-import-preview-counts">
				{{ t("feature-board-import.dialog.check.sections", board.sectionCount) }},
				{{ t("feature-board-import.dialog.check.cards", board.cardCount) }}
			</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { InfoAlert } from "@ui-alert";
import { useI18n } from "vue-i18n";

defineProps<{
	isChecking: boolean;
	board?: { title: string; sectionCount: number; cardCount: number };
	isNotChecked: boolean;
}>();

const { t } = useI18n();
</script>

<style scoped>
.preview:not(:empty) {
	margin-top: 12px;
}

.board-title {
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
</style>

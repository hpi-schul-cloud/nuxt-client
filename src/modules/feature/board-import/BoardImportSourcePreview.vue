<template>
	<div class="preview" aria-live="polite" data-testid="board-import-preview">
		<div v-if="isChecking" class="d-flex align-center ga-2 text-body-2" data-testid="board-import-preview-checking">
			<VProgressCircular indeterminate size="16" width="2" color="primary" aria-hidden="true" />
			{{ t("feature-board-import.dialog.check.checking") }}
		</div>
		<InfoAlert v-else-if="isNotChecked" data-testid="board-import-preview-not-checked">
			{{ t("feature-board-import.dialog.check.notChecked") }}
		</InfoAlert>
		<SuccessAlert v-else-if="board" data-testid="board-import-preview-board">
			<div class="board-line">
				<span
					v-if="board.title"
					class="board-title font-weight-bold"
					:title="board.title"
					data-testid="board-import-preview-title"
				>
					{{ board.title }}
				</span>
				<span v-if="board.title" aria-hidden="true">·</span>
				<span class="board-counts" data-testid="board-import-preview-counts">
					{{ t("feature-board-import.dialog.check.sections", board.sectionCount) }},
					{{ t("feature-board-import.dialog.check.cards", board.cardCount) }}
				</span>
			</div>
		</SuccessAlert>
	</div>
</template>

<script setup lang="ts">
import { BoardImportSourceCheckBoardResponse } from "@api-board-import";
import { InfoAlert, SuccessAlert } from "@ui-alert";
import { useI18n } from "vue-i18n";

defineProps<{
	isChecking: boolean;
	board?: BoardImportSourceCheckBoardResponse;
	isNotChecked: boolean;
}>();

const { t } = useI18n();
</script>

<style scoped>
.preview:not(:empty) {
	margin-top: 12px;
}

.board-line {
	display: flex;
	gap: 6px;
}

.board-counts {
	flex: none;
}

.board-title {
	min-width: 0;
	overflow: hidden;
	white-space: nowrap;
	text-overflow: ellipsis;
}
</style>

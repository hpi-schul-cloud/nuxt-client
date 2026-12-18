<template>
	<VChip size="small" variant="tonal" :color="COLORS[result]" :prepend-icon="BOARD_IMPORT_RESULT_ICONS[result]">
		<span class="chip-text">{{ t(`feature-board-import.report.result.${result}`) }}</span>
	</VChip>
</template>

<script setup lang="ts">
import { BOARD_IMPORT_RESULT_ICONS, BoardImportReportResult } from "./board-import-report";
import { useI18n } from "vue-i18n";

const COLORS: Record<BoardImportReportResult, string> = {
	[BoardImportReportResult.ADJUSTED]: "info",
	[BoardImportReportResult.MISSING]: "warning",
};

defineProps<{ result: BoardImportReportResult }>();

const { t } = useI18n();
</script>

<style scoped>
/* The tonal chip takes its text color from the status color, which has too little contrast for text. */
.chip-text {
	color: rgba(var(--v-theme-on-surface));
}
</style>

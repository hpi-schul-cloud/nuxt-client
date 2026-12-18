<template>
	<WarningChip role="button" :aria-label="label">
		{{ t("feature-board-import.job.incomplete") }}
	</WarningChip>
</template>

<script setup lang="ts">
import { WarningChip } from "@ui-chip";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();

const label = computed(() => `${t("feature-board-import.job.incomplete")}: ${t("feature-board-import.report.show")}`);
</script>

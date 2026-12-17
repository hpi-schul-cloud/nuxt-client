<template>
	<div>
		<button
			type="button"
			class="help-toggle d-inline-flex align-center text-primary-darken-1 font-weight-bold text-body-2"
			:aria-expanded="isOpen"
			:aria-controls="helpId"
			data-testid="board-import-help-toggle"
			@click="isOpen = !isOpen"
		>
			{{ title }}
			<VIcon :icon="isOpen ? mdiChevronUp : mdiChevronDown" size="18" aria-hidden="true" />
		</button>
		<VExpandTransition>
			<div v-show="isOpen" :id="helpId" data-testid="board-import-help">
				<ol class="help-steps bg-surface-light rounded text-body-2 mt-1 py-2 pr-4">
					<li v-for="(step, index) in steps" :key="index">{{ step }}</li>
				</ol>
			</div>
		</VExpandTransition>
	</div>
</template>

<script setup lang="ts">
import { BOARD_IMPORT_SOURCE_LABELS, BoardImportSource, isFileSource } from "./board-import-source";
import { useUid } from "@/utils/uid";
import { mdiChevronDown, mdiChevronUp } from "@icons/material";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const STEP_COUNT = 4;

const props = defineProps<{ source: BoardImportSource }>();

const isOpen = defineModel("isOpen", { type: Boolean, default: false });

const { t } = useI18n();
const { uid } = useUid();

const helpId = `board-import-help-${uid.value}`;
const title = computed(() =>
	t(`feature-board-import.dialog.help.${isFileSource(props.source) ? "exportTitle" : "shareTitle"}`, {
		source: BOARD_IMPORT_SOURCE_LABELS[props.source],
	})
);
const steps = computed(() =>
	Array.from({ length: STEP_COUNT }, (_, index) =>
		t(`feature-board-import.dialog.help.${props.source}.step${index + 1}`)
	)
);
</script>

<style scoped>
.help-toggle {
	gap: 2px;
	text-align: start;
	text-decoration: underline;
}

.help-toggle:focus-visible {
	outline: 2px solid rgb(var(--v-theme-primary));
	outline-offset: 2px;
}

.help-steps {
	padding-left: 32px;
}
</style>

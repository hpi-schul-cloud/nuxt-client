<template>
	<fieldset ref="group" class="source-select" :aria-describedby="errorId" data-testid="board-import-source">
		<legend class="mb-2">{{ t("feature-board-import.dialog.source.label") }}</legend>
		<div class="d-flex ga-2">
			<label v-for="value in sources" :key="value" class="source-option" :data-testid="`board-import-source-${value}`">
				<input
					type="radio"
					class="source-option-input"
					:name="groupName"
					:value="value"
					:checked="modelValue === value"
					@change="emit('update:modelValue', value)"
				/>
				<span class="source-option-label rounded">{{ BOARD_IMPORT_SOURCE_LABELS[value] }}</span>
			</label>
		</div>
		<div
			:id="errorId"
			role="alert"
			class="text-error text-caption"
			:class="{ 'mt-1': errorMessages.length }"
			data-testid="board-import-source-error"
		>
			<div v-for="(message, index) in errorMessages" :key="index">{{ message }}</div>
		</div>
	</fieldset>
</template>

<script setup lang="ts">
import { BOARD_IMPORT_SOURCE_LABELS, BoardImportSource } from "./board-import-source";
import { useUid } from "@/utils/uid";
import { nextTick, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

defineProps<{
	modelValue: BoardImportSource;
	sources: BoardImportSource[];
	errorMessages: string[];
}>();

// Only a selection by the user gives the event.
const emit = defineEmits<{ "update:modelValue": [source: BoardImportSource] }>();

const { t } = useI18n();
const { uid } = useUid();

const group = useTemplateRef("group");
const groupName = `board-import-source-${uid.value}`;
const errorId = `board-import-source-error-${uid.value}`;

const focusSelected = async (): Promise<void> => {
	await nextTick();
	group.value?.querySelector<HTMLInputElement>("input:checked")?.focus();
};

defineExpose({ focusSelected });
</script>

<style scoped>
.source-select {
	border: none;
	min-width: 0;
}

.source-option {
	flex: 1;
	position: relative;
}

.source-option-input {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	margin: 0;
	opacity: 0;
	cursor: pointer;
}

.source-option-label {
	display: block;
	padding: 8px 4px;
	text-align: center;
	font-weight: 700;
	box-shadow: inset 0 0 0 1px rgba(var(--v-theme-on-surface), 0.3);
	pointer-events: none;
}

.source-option-input:hover:not(:checked) + .source-option-label {
	background-color: rgb(var(--v-theme-surface-light));
}

.source-option-input:checked + .source-option-label {
	background-color: rgb(var(--v-theme-primary-lighten));
	box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-primary-darken-1));
}

.source-option-input:focus-visible + .source-option-label {
	outline: 2px solid rgb(var(--v-theme-primary));
	outline-offset: 2px;
}
</style>

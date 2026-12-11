<template>
	<div>
		<input
			ref="fileInput"
			type="file"
			hidden
			tabindex="-1"
			:accept="accept"
			:aria-label="t('feature-board-import.dialog.fileArea.select')"
			data-testid="board-import-file-input"
			@change="onInputChange"
		/>
		<div
			v-if="!file"
			class="drop-zone d-flex flex-column align-center ga-2 pa-4 rounded"
			:class="{ 'drop-zone--active': isDragging, 'drop-zone--error': errorMessages.length > 0 }"
			data-testid="board-import-file-drop-zone"
			@dragenter.prevent="isDragging = true"
			@dragover.prevent="isDragging = true"
			@dragleave.prevent="onDragLeave"
			@drop.prevent="onDrop"
		>
			<VIcon :icon="mdiTrayArrowUp" color="primary" aria-hidden="true" />
			<span>{{ t("feature-board-import.dialog.fileArea.drop") }}</span>
			<VBtn
				ref="selectButton"
				variant="outlined"
				color="primary"
				:aria-describedby="`${hintId} ${errorId}`"
				data-testid="board-import-file-select"
				@click="fileInput?.click()"
			>
				{{ t("feature-board-import.dialog.fileArea.select") }}
			</VBtn>
			<span :id="hintId" class="text-caption text-medium-emphasis">{{ hint }}</span>
		</div>
		<div
			v-else
			class="file-row d-flex align-center ga-3 pa-2 pl-4 rounded"
			:class="{ 'file-row--error': errorMessages.length > 0 }"
			data-testid="board-import-file-selected"
		>
			<VIcon :icon="mdiFileDocumentOutline" aria-hidden="true" />
			<span class="file-name flex-grow-1 font-weight-bold" data-testid="board-import-file-name">{{ file.name }}</span>
			<span class="text-caption text-medium-emphasis text-no-wrap" data-testid="board-import-file-size">
				{{ formatBytes(file.size, 1) }}
			</span>
			<VBtn
				ref="removeButton"
				variant="text"
				:aria-label="t('feature-board-import.dialog.fileArea.removeFile', { name: file.name })"
				:aria-describedby="errorId"
				data-testid="board-import-file-remove"
				@click="onRemove"
			>
				{{ t("common.actions.remove") }}
			</VBtn>
		</div>
		<div :id="errorId" role="alert" class="text-error text-caption mt-1" data-testid="board-import-file-error">
			<div v-for="(message, index) in errorMessages" :key="index">{{ message }}</div>
		</div>
	</div>
</template>

<script setup lang="ts">
import { formatBytes } from "@/utils/fileSize";
import { useUid } from "@/utils/uid";
import { mdiFileDocumentOutline, mdiTrayArrowUp } from "@icons/material";
import { type ComponentPublicInstance, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";

const { errorMessages = [] } = defineProps<{
	accept: string;
	hint: string;
	errorMessages?: string[];
}>();

const file = defineModel<File | null>({ default: null });

const { t } = useI18n();
const { uid } = useUid();
const hintId = `board-import-file-hint-${uid.value}`;
const errorId = `board-import-file-error-${uid.value}`;

const fileInput = ref<HTMLInputElement>();
const selectButton = ref<ComponentPublicInstance>();
const removeButton = ref<ComponentPublicInstance>();
const isDragging = ref(false);

// The focused button leaves the page when the file changes, so the focus moves to the button that replaces it.
const focusButton = async (button: typeof selectButton): Promise<void> => {
	await nextTick();
	(button.value?.$el as HTMLElement | undefined)?.focus();
};

const selectFile = (selectedFile?: File): void => {
	if (!selectedFile) return;

	file.value = selectedFile;
	focusButton(removeButton);
};

const onInputChange = (event: Event): void => {
	const input = event.target as HTMLInputElement;
	selectFile(input.files?.[0]);
	// The same file can be selected again after it was removed.
	input.value = "";
};

const onDragLeave = (event: DragEvent): void => {
	const zone = event.currentTarget as HTMLElement;
	if (!zone.contains(event.relatedTarget as Node | null)) isDragging.value = false;
};

const onDrop = (event: DragEvent): void => {
	isDragging.value = false;
	selectFile(event.dataTransfer?.files[0]);
};

const onRemove = (): void => {
	file.value = null;
	focusButton(selectButton);
};
</script>

<style scoped>
.drop-zone {
	border: 2px dashed rgba(var(--v-theme-on-surface), 0.38);
	text-align: center;
}

.drop-zone--active {
	border-color: rgb(var(--v-theme-primary));
	background-color: rgba(var(--v-theme-primary), 0.08);
}

.file-row {
	border: 1px solid rgba(var(--v-theme-on-surface), 0.38);
}

.drop-zone--error,
.file-row--error {
	border-color: rgb(var(--v-theme-error));
}

.file-name {
	min-width: 0;
	overflow-wrap: anywhere;
}
</style>

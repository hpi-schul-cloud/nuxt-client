<template>
	<VCard
		ref="tile"
		tag="button"
		type="button"
		class="board-import-tile w-100 text-left bg-white"
		variant="outlined"
		aria-haspopup="dialog"
		:aria-labelledby="titleId"
		:aria-describedby="subtitleId"
		data-testid="board-import-tile"
		@click="isDialogOpen = true"
	>
		<VCardText class="d-flex flex-column ga-1">
			<VIcon color="primary" :icon="mdiImport" />
			<span :id="subtitleId" class="text-medium-emphasis" data-testid="board-import-tile-subtitle">
				{{ t("feature-board-import.tile.subtitle") }}
			</span>
			<span :id="titleId" class="text-body-1 font-weight-bold" data-testid="board-import-tile-title">
				{{ t("feature-board-import.title") }}
			</span>
		</VCardText>
	</VCard>
</template>

<script setup lang="ts">
import { mdiImport } from "@icons/material";
import { nextTick, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { VCard } from "vuetify/components";

const isDialogOpen = defineModel<boolean>("isDialogOpen", { required: true });

const { t } = useI18n();

const titleId = useId();
const subtitleId = useId();

const tile = useTemplateRef<InstanceType<typeof VCard>>("tile");

// The dialog has no activator, so it does not give the focus back.
watch(isDialogOpen, async (isOpen) => {
	if (isOpen) return;

	await nextTick();
	tile.value?.$el.focus();
});
</script>

<style scoped>
.board-import-tile {
	border: 2px dashed rgb(var(--v-theme-primary));
}
</style>

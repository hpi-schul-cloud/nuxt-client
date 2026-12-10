<template>
	<SvsDialog
		v-model="isOpen"
		is-open-state-managed-externally
		:title="t('pages.rooms.deleteDialog.title', { count: roomCount }, roomCount)"
		data-testid="room-delete-dialog"
		@cancel="emit('cancel')"
		@after-leave="emit('after-leave')"
	>
		<template #content>
			<p class="room-delete-text mb-2" data-testid="room-delete-text">
				{{ t("pages.rooms.deleteDialog.text", { name: roomName, count: roomCount }, roomCount) }}
			</p>
			<p class="text-medium-emphasis mb-0" data-testid="room-delete-hint">
				{{ t("pages.rooms.deleteDialog.undoHint") }}
			</p>
		</template>
		<template #actions>
			<SvsDialogBtnCancel data-testid="room-delete-cancel" @click="emit('cancel')" />
			<VBtn
				class="px-6"
				color="error"
				variant="flat"
				data-testid="room-delete-confirm"
				:text="t('pages.rooms.deleteDialog.confirm', { count: roomCount }, roomCount)"
				@click="emit('confirm')"
			/>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { SvsDialog, SvsDialogBtnCancel } from "@ui-dialog";
import { useI18n } from "vue-i18n";

// Asks before rooms are deleted with room grouping, where the deletion can still be undone from its notification.
withDefaults(defineProps<{ roomName?: string; roomCount?: number }>(), { roomName: "", roomCount: 1 });

const emit = defineEmits<{
	confirm: [];
	cancel: [];
	"after-leave": [];
}>();

const isOpen = defineModel<boolean>({ default: false });

const { t } = useI18n();
</script>

<style scoped>
.room-delete-text {
	overflow-wrap: anywhere;
}
</style>

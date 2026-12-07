<template>
	<SvsDialog
		v-model="isOpen"
		is-open-state-managed-externally
		:title="title"
		:is-loading="isSaving"
		:persistent="isSaving"
		:are-actions-disabled="isSaving"
		:confirm-btn-lang-key="mode === 'create' ? 'common.actions.add' : 'common.actions.save'"
		data-testid="room-group-name-dialog"
		@confirm="onSubmit"
		@cancel="emit('cancel')"
		@after-leave="emit('after-leave')"
	>
		<template #content>
			<RoomGroupNameField
				ref="fieldRef"
				v-model="name"
				autofocus
				:group-id="groupId"
				:existing-groups="existingGroups"
				:server-error="serverError"
				:readonly="isSaving"
				@submit="onSubmit"
				@clear-server-error="emit('clear-server-error')"
			/>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import RoomGroupNameField from "./RoomGroupNameField.vue";
import { RoomGroupNameErrorReason } from "@data-room";
import { SvsDialog } from "@ui-dialog";
import { computed, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		mode: "create" | "rename";
		initialName?: string;
		/** Id of the renamed group; excluded from the duplicate check. */
		groupId?: string;
		existingGroups?: { id: string; name: string }[];
		isSaving?: boolean;
		serverError?: RoomGroupNameErrorReason;
	}>(),
	{ initialName: "", groupId: undefined, existingGroups: () => [], isSaving: false, serverError: undefined }
);

const emit = defineEmits<{
	submit: [name: string];
	cancel: [];
	"clear-server-error": [];
	"after-leave": [];
}>();

const isOpen = defineModel<boolean>({ default: false });

const { t } = useI18n();

const name = ref("");
const fieldRef = useTemplateRef("fieldRef");

const title = computed(() =>
	t(props.mode === "create" ? "pages.rooms.groups.dialog.create.title" : "pages.rooms.groups.dialog.rename.title")
);

watch(
	isOpen,
	(open) => {
		if (!open) return;
		name.value = props.initialName;
		fieldRef.value?.reset();
	},
	{ immediate: true }
);

const onSubmit = () => {
	if (props.isSaving) return;
	const normalized = fieldRef.value?.validate();
	if (normalized !== undefined) emit("submit", normalized);
};
</script>

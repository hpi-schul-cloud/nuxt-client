<template>
	<SvsDialog
		v-model="isOpen"
		is-open-state-managed-externally
		scrollable
		:title="t(roomCount > 1 ? 'pages.rooms.groups.moveDialog.titleMany' : 'pages.rooms.groups.moveDialog.title')"
		:is-loading="isBusy"
		:persistent="isBusy"
		:are-actions-disabled="isBusy"
		:confirm-btn-disabled="!canConfirm"
		:confirm-btn-lang-key="isNewGroupSelected ? 'pages.rooms.groups.moveDialog.createAndMove' : 'common.actions.move'"
		data-testid="room-move-dialog"
		@confirm="onConfirm"
		@cancel="emit('cancel')"
		@after-enter="focusFirstTarget"
		@after-leave="emit('after-leave')"
	>
		<template #content>
			<p :id="questionId" class="room-move-question mb-3">{{ question }}</p>
			<VSheet border rounded="lg" class="mb-2">
				<VRadioGroup
					ref="radioGroupRef"
					v-model="selectedKey"
					:aria-labelledby="questionId"
					:disabled="isBusy"
					hide-details
				>
					<template v-for="target in targets" :key="target.key">
						<VRadio
							:value="target.key"
							:disabled="target.key === currentKey"
							:label="
								target.key === currentKey
									? t('pages.rooms.groups.moveDialog.current', { name: target.label })
									: target.label
							"
							:data-testid="target.testId"
							class="room-move-target px-2"
						/>
						<VDivider />
					</template>
					<VRadio
						:value="NEW_GROUP_KEY"
						:disabled="isGroupLimitReached"
						:aria-describedby="isGroupLimitReached ? limitHintId : undefined"
						class="room-move-target px-2"
						data-testid="room-move-target-new"
						@click="onNewGroupClick"
					>
						<template #label>
							<span class="d-inline-flex align-center ga-1">
								<VIcon :icon="mdiPlus" size="small" aria-hidden="true" />
								{{ t("pages.rooms.groups.moveDialog.newGroup") }}
							</span>
						</template>
					</VRadio>
				</VRadioGroup>
			</VSheet>
			<p
				v-if="isGroupLimitReached"
				:id="limitHintId"
				class="text-body-2 text-medium-emphasis mb-2"
				data-testid="room-move-new-group-limit"
			>
				{{ t("pages.rooms.groups.validation.LIMIT", { max: MAX_ROOM_GROUPS }) }}
			</p>
			<!-- Outside the radio group: arrow keys keep moving between the targets, Tab reaches the name. -->
			<VExpandTransition @after-enter="onNewGroupRevealed">
				<div v-if="isNewGroupSelected" ref="newGroupRef" class="pt-2">
					<RoomGroupNameField
						ref="nameFieldRef"
						v-model="newGroupName"
						:existing-groups="arrangementStore.groups"
						:server-error="nameError"
						:readonly="isBusy"
						test-id="room-move-new-group-name"
						@submit="onConfirm"
						@clear-server-error="nameError = undefined"
					/>
				</div>
			</VExpandTransition>
			<!-- Always rendered, so the inserted text is announced as a status change. -->
			<p
				class="text-body-2 mb-0"
				:class="{ 'mt-2': isCreatedNotMovedVisible }"
				role="status"
				data-testid="room-move-created-not-moved"
			>
				<template v-if="isCreatedNotMovedVisible">
					{{
						t("pages.rooms.groups.moveDialog.createdNotMoved", { name: createdGroupName, count: roomCount }, roomCount)
					}}
				</template>
			</p>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { RoomMoveTarget } from "./room-arrangement-drop";
import RoomGroupNameField from "./RoomGroupNameField.vue";
import { MAX_ROOM_GROUPS, type RoomGroupNameErrorReason, useRoomArrangementStore } from "@data-room";
import { mdiPlus } from "@icons/material";
import { SvsDialog } from "@ui-dialog";
import { storeToRefs } from "pinia";
import { computed, nextTick, ref, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = withDefaults(
	defineProps<{
		roomName: string;
		targets: RoomMoveTarget[];
		/** Section the room or all selected rooms are in; it cannot be chosen. */
		currentKey?: string;
		isMoving?: boolean;
		/** Number of rooms moved at once; the room name is only used for a single room. */
		roomCount?: number;
	}>(),
	{ currentKey: undefined, isMoving: false, roomCount: 1 }
);

const emit = defineEmits<{
	confirm: [targetKey: string];
	cancel: [];
	"after-leave": [];
}>();

const isOpen = defineModel<boolean>({ default: false });
const questionId = `room-move-question-${useId()}`;
const limitHintId = `room-move-limit-${useId()}`;

const { t } = useI18n();

const NEW_GROUP_KEY = "new-room-group";
const arrangementStore = useRoomArrangementStore();
const { isGroupLimitReached } = storeToRefs(arrangementStore);

const selectedKey = ref<string | null>(null);
const newGroupName = ref("");
const isSaving = ref(false);
const nameError = ref<RoomGroupNameErrorReason>();
/** Group created in this dialog; a retry after a failed move uses it without creating it again. */
const createdGroupName = ref<string>();
/** The last move ended while the dialog stayed open, i.e. it failed. */
const hasMoveFailed = ref(false);
let isAwaitingMove = false;

const isBusy = computed(() => props.isMoving || isSaving.value);
const isNewGroupSelected = computed(() => selectedKey.value === NEW_GROUP_KEY);
const isCreatedNotMovedVisible = computed(
	() => createdGroupName.value !== undefined && hasMoveFailed.value && !isBusy.value
);

// A successful move closes the dialog in the same update that ends it, so only a failure leaves it open here.
watch(
	() => props.isMoving,
	(isMoving) => {
		if (isMoving || !isAwaitingMove) return;
		isAwaitingMove = false;
		hasMoveFailed.value = isOpen.value;
		// The name field that had focus is gone once the new group is selected; focus moves to that group's option.
		if (hasMoveFailed.value) void focusSelectedTarget();
	}
);

const emitConfirm = (targetKey: string) => {
	hasMoveFailed.value = false;
	isAwaitingMove = true;
	emit("confirm", targetKey);
};

const radioGroupRef = useTemplateRef("radioGroupRef");
const nameFieldRef = useTemplateRef("nameFieldRef");
const newGroupRef = useTemplateRef("newGroupRef");

const focusSelectedTarget = async () => {
	await nextTick();
	const root: unknown = radioGroupRef.value?.$el;
	if (root instanceof HTMLElement) root.querySelector<HTMLInputElement>("input[type='radio']:checked")?.focus();
};

// Runs before VDialog's own focus handling, which then keeps focus inside the dialog where it is.
const focusFirstTarget = () => {
	const root: unknown = radioGroupRef.value?.$el;
	if (root instanceof HTMLElement) {
		root.querySelector<HTMLInputElement>("input[type='radio']:not(:disabled)")?.focus();
	}
};

// Choosing the option with a pointer continues in the name field; arrow keys only pass by it (click detail 0).
let focusNameWhenRevealed = false;
const onNewGroupClick = (event: MouseEvent) => {
	focusNameWhenRevealed = event.detail > 0;
	if (focusNameWhenRevealed && isNewGroupSelected.value && nameFieldRef.value) nameFieldRef.value.focus();
};

const onNewGroupRevealed = () => {
	if (focusNameWhenRevealed) nameFieldRef.value?.focus();
	else newGroupRef.value?.scrollIntoView?.({ block: "nearest" });
	focusNameWhenRevealed = false;
};

const question = computed(() =>
	props.roomCount > 1
		? t("pages.rooms.groups.moveDialog.textMany", { count: props.roomCount }, props.roomCount)
		: t("pages.rooms.groups.moveDialog.text", { name: props.roomName })
);

const canConfirm = computed(() => {
	if (isNewGroupSelected.value) return !isGroupLimitReached.value;
	return (
		selectedKey.value !== null &&
		selectedKey.value !== props.currentKey &&
		props.targets.some((target) => target.key === selectedKey.value)
	);
});

watch(
	isOpen,
	(open) => {
		if (!open) return;
		selectedKey.value = null;
		newGroupName.value = "";
		nameError.value = undefined;
		createdGroupName.value = undefined;
		hasMoveFailed.value = false;
		isAwaitingMove = false;
		nameFieldRef.value?.reset();
	},
	{ immediate: true }
);

const focusNameField = async () => {
	await nextTick();
	nameFieldRef.value?.focus();
};

// Creates the group first and then moves into it; name errors are shown at the field and nothing is created.
const createGroupAndConfirm = async () => {
	const name = nameFieldRef.value?.validate();
	if (name === undefined) {
		await focusNameField();
		return;
	}
	isSaving.value = true;
	try {
		const result = await arrangementStore.createGroup(name);
		if (result.success && result.createdGroupId) {
			const groupId = result.createdGroupId;
			createdGroupName.value = result.arrangement.groups.find((group) => group.id === groupId)?.name ?? name;
			selectedKey.value = groupId;
			newGroupName.value = "";
			nameFieldRef.value?.reset();
			emitConfirm(groupId);
		} else if (!result.success && result.failure === "name") {
			nameError.value = result.nameError;
			await focusNameField();
		}
	} finally {
		isSaving.value = false;
	}
};

const onConfirm = async () => {
	if (isBusy.value || selectedKey.value === null || !canConfirm.value) return;
	if (isNewGroupSelected.value) await createGroupAndConfirm();
	else emitConfirm(selectedKey.value);
};
</script>

<style scoped>
.room-move-question {
	overflow-wrap: anywhere;
}

.room-move-target {
	min-block-size: 48px;
}

.room-move-target :deep(.v-label) {
	overflow-wrap: anywhere;
	flex: 1;
	min-width: 0;
}
</style>

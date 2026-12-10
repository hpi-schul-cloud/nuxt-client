<template>
	<div
		ref="rootRef"
		class="room-grouped-overview"
		:class="{ 'room-grouped-overview--dragging-selection': isDraggingSelection }"
		data-testid="room-grouped-overview"
	>
		<RoomSelectionToolbar
			v-if="view && !hasLoadError && rooms.length > 0"
			class="mb-4"
			:total-count="rooms.length"
			:is-active="selection.isActive"
			:selected-count="selectedRoomIds.length"
			:selectable-count="arrangeableRoomIds.length"
			:can-start="isReady && !isActing && arrangeableRoomIds.length > 0"
			:disabled="isActing"
			:is-busy="runningOperation !== undefined"
			:can-move="canEdit"
			:move-limit="MAX_BULK_MOVE_ROOMS"
			:show-archive="isArchiveEnabled"
			:can-archive="canActOn('archiveRoom', selectedRoomIds)"
			:can-delete="canActOn('deleteRoom', selectedRoomIds)"
			:show-owner-hint="showOwnerHint"
			@start="startSelection"
			@end="endSelection"
			@select-all="onSelectAll(arrangeableRoomIds, $event)"
			@move="openBulkMoveDialog"
			@archive="actOnSelection('archiveRoom')"
			@delete="actOnSelection('deleteRoom')"
		/>

		<template v-if="hasLoadError">
			<WarningAlert data-testid="room-groups-load-error">
				<div class="d-flex flex-wrap align-center ga-2">
					<span>{{ t("pages.rooms.groups.loadError") }}</span>
					<VBtn variant="outlined" size="small" :loading="isLoading" data-testid="room-groups-retry" @click="retry">
						{{ t("pages.rooms.groups.retry") }}
					</VBtn>
				</div>
			</WarningAlert>
			<RoomGrid v-if="roomsStatus === 'loaded' && rooms.length > 0" :rooms readonly />
		</template>
		<template v-else-if="view">
			<RoomGroupsOnboardingLine
				v-if="isOnboardingVisible"
				class="mb-4"
				:disabled="!canEdit"
				@add="openCreateDialog(onboardingAddSelector)"
				@dismiss="dismissOnboarding"
			/>
			<Sortable
				:list="sections"
				item-key="id"
				class="room-group-list"
				:options="groupSortableOptions"
				data-testid="room-group-list"
				@start="onGroupDragStart"
				@end="onGroupDropEnd"
			>
				<template #item="{ element, index }">
					<RoomGroupSection
						:group="element"
						:is-ungrouped="element.id === UNGROUPED_SECTION_KEY"
						:show-heading="view.groups.length > 0 || selection.isActive || element.collapsed"
						:rooms="element.rooms"
						:group-index="sectionMeta.get(element.id)?.groupIndex ?? 0"
						:section-index="index"
						:group-count="sections.length"
						:index-offset="sectionMeta.get(element.id)?.indexOffset ?? 0"
						:disabled="!canEdit || isActing"
						:is-dragging-room="isDraggingRoom"
						:is-drop-target="isDraggingSelection && dropTargetKey === element.id"
						:is-new="newGroupId === element.id"
						:selectable="selection.isActive"
						:selected-room-ids="selection.roomIds"
						@drop="onRoomDrop"
						@drag-start="isDraggingRoom = true"
						@drag-end="onRoomDragEnd"
						@move-to-group="openMoveDialog"
						@archive-room="archiveSingleRoom"
						@delete-room="deleteSingleRoom"
						@toggle="onToggleGroup(element, $event)"
						@rename="openRenameDialog(element)"
						@delete="requestDelete(element)"
						@move-up="onMoveGroup(element, -1)"
						@move-down="onMoveGroup(element, 1)"
						@select-room="onSelectRoom"
						@select-all="onSelectAll"
					/>
				</template>
			</Sortable>
		</template>

		<RoomGroupNameDialog
			v-model="nameDialog.isOpen"
			:mode="nameDialog.mode"
			:initial-name="nameDialog.initialName"
			:group-id="nameDialog.groupId"
			:existing-groups="groups"
			:is-saving="nameDialog.isSaving || isMutating"
			:server-error="nameDialog.serverError"
			@submit="onNameSubmit"
			@cancel="closeNameDialog"
			@clear-server-error="nameDialog.serverError = undefined"
			@after-leave="onDialogAfterLeave"
		/>
		<RoomGroupDeleteDialog
			v-model="deleteDialog.isOpen"
			:group-name="deleteDialog.group?.name ?? ''"
			:room-count="deleteDialog.group?.rooms.length ?? 0"
			:is-deleting="deleteDialog.isDeleting || isMutating"
			@confirm="onDeleteConfirm"
			@cancel="closeDeleteDialog"
			@after-leave="onDialogAfterLeave"
		/>
		<RoomDeleteDialog
			v-model="roomDeleteDialog.isOpen"
			:room-name="roomDeleteDialog.roomName"
			:room-count="roomDeleteDialog.roomCount"
			@confirm="closeRoomDeleteDialog(true)"
			@cancel="closeRoomDeleteDialog(false)"
			@after-leave="onDialogAfterLeave"
		/>
		<RoomMoveDialog
			v-model="moveDialog.isOpen"
			:room-name="moveDialog.room?.name ?? roomsById.get(moveDialog.roomIds?.[0] ?? '')?.name ?? ''"
			:targets="moveTargets"
			:current-key="moveDialog.sourceKey"
			:room-count="moveDialog.roomIds?.length ?? 1"
			:is-moving="moveDialog.isMoving || isMutating"
			@confirm="onMoveDialogConfirm"
			@cancel="closeMoveDialog"
			@after-leave="onDialogAfterLeave"
		/>
	</div>
</template>

<script setup lang="ts">
import {
	findRoomSectionKey,
	getSectionRooms,
	groupIdToSectionKey,
	moveSectionInOrder,
	rememberDomPosition,
	restoreDomPosition,
	RoomDrop,
	RoomMoveTarget,
	sectionKeyToGroupId,
	toRoomMoveCommand,
	UNGROUPED_SECTION_KEY,
} from "./room-arrangement-drop";
import RoomDeleteDialog from "./RoomDeleteDialog.vue";
import RoomGrid from "./RoomGrid.vue";
import RoomGroupDeleteDialog from "./RoomGroupDeleteDialog.vue";
import RoomGroupNameDialog from "./RoomGroupNameDialog.vue";
import RoomGroupSection from "./RoomGroupSection.vue";
import RoomGroupsOnboardingLine from "./RoomGroupsOnboardingLine.vue";
import RoomMoveDialog from "./RoomMoveDialog.vue";
import RoomSelectionToolbar from "./RoomSelectionToolbar.vue";
import { useSelectedRoomsDragStack } from "./useSelectedRoomsDragStack";
import { useAriaLiveNotifier } from "@/composables/ariaLiveNotifier";
import { RoomItem } from "@/types/room/Room";
import { notifyError, notifySuccess, notifyWarning, useNotificationStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import {
	RoomArrangementUndoDescription,
	RoomArrangementView,
	RoomGroupNameErrorReason,
	RoomGroupView,
	RoomMoveCommand,
	useRoomArrangementStore,
	useRoomStore,
} from "@data-room";
import { WarningAlert } from "@ui-alert";
import { getSortableOptions } from "@util-sorting";
import { useEventListener, usePreferredReducedMotion } from "@vueuse/core";
import { storeToRefs } from "pinia";
import { SortableEvent } from "sortablejs";
import { Sortable } from "sortablejs-vue3";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

/** The server moves at most this many rooms with one request. */
const MAX_BULK_MOVE_ROOMS = 500;

const { t } = useI18n();
const { notifyOnScreenReader } = useAriaLiveNotifier();

const arrangementStore = useRoomArrangementStore();
const {
	view,
	groups,
	canEdit,
	isReady,
	isMutating,
	isLoading,
	hasLoadError,
	roomsStatus,
	confirmGroupDeletion,
	isUndoing,
	isUndoOffered,
	undoDescription,
	undoId,
	isOnboardingDismissed,
	sectionOrder,
	ungroupedCollapsed,
} = storeToRefs(arrangementStore);
const roomStore = useRoomStore();
const { rooms } = storeToRefs(roomStore);

const rootRef = useTemplateRef("rootRef");
const reducedMotion = usePreferredReducedMotion();

const isDraggingRoom = ref(false);
const roomsById = computed(() => new Map(rooms.value.map((room) => [room.id, room])));

// Sections in page order. "Ungrouped" keeps its saved place, but is only shown while it has rooms or is a drop target.
const isUngroupedVisible = computed(() => (view.value?.ungrouped.length ?? 0) > 0 || isDraggingRoom.value);

const sections = computed<RoomGroupView[]>(() => {
	const current = view.value;
	if (!current) return [];
	const groupsById = new Map(current.groups.map((group) => [group.id, group]));
	return sectionOrder.value.flatMap((id): RoomGroupView[] => {
		if (id !== null) {
			const group = groupsById.get(id);
			return group ? [group] : [];
		}
		if (!isUngroupedVisible.value) return [];
		return [
			{
				id: UNGROUPED_SECTION_KEY,
				name: t("pages.rooms.groups.ungrouped"),
				rooms: current.ungrouped,
				collapsed: ungroupedCollapsed.value,
			},
		];
	});
});

// Stable test ids and unique room indexes across all sections, computed once per change instead of per render.
const sectionMeta = computed(() => {
	const meta = new Map<string, { groupIndex: number; indexOffset: number }>();
	let indexOffset = 0;
	let groupIndex = 0;
	sections.value.forEach((section) => {
		const isUngrouped = section.id === UNGROUPED_SECTION_KEY;
		meta.set(section.id, { groupIndex: isUngrouped ? 0 : groupIndex++, indexOffset });
		indexOffset += section.rooms.length;
	});
	return meta;
});

const groupSortableOptions = computed(() =>
	getSortableOptions({
		group: "room-groups",
		handle: ".room-group-drag-handle",
		draggable: ".room-group-sortable-item",
		disabled: !canEdit.value || selection.isActive || isActing.value,
		animation: reducedMotion.value === "reduce" ? 0 : 250,
	})
);

const sectionLabel = (key: string) =>
	key === UNGROUPED_SECTION_KEY
		? t("pages.rooms.groups.ungrouped")
		: (groups.value.find((group) => group.id === key)?.name ?? "");

const retry = () => arrangementStore.loadOverview();

// Focus handling
let pendingFocusSelector: string | undefined;

// Triggers outside this component (e.g. the page menu) are found in the document.
// Resolves to whether the element took the focus; a disabled button does not.
const focusElement = (selector: string) => {
	const element = rootRef.value?.querySelector<HTMLElement>(selector) ?? document.querySelector<HTMLElement>(selector);
	element?.focus();
	return element !== null && element !== undefined && document.activeElement === element;
};

// Named groups are focused via their accordion button; the ungrouped heading itself is focusable.
const headingSelector = (key: string) => `#room-group-heading-${key} button`;
const roomsMenuSelector = "[data-testid='rooms-menu']";
const groupMenuSelector = (groupId: string) => `[data-group-id='${groupId}'] [data-testid='room-group-menu']`;
const roomMenuSelector = (roomId: string) => `[data-room-id='${roomId}'] [data-testid='room-card-menu']`;
const groupToggleSelector = (groupId: string) => `[data-group-id='${groupId}'] [data-testid='room-group-toggle']`;
const selectionStartSelector = "[data-testid='room-selection-start']";
const selectionDeleteSelector = "[data-testid='room-selection-delete']";
const selectionMoveSelector = "[data-testid='room-selection-move']";

const isSectionCollapsed = (key: string) => sections.value.find((section) => section.id === key)?.collapsed === true;

// A room inside a collapsed group cannot be focused, so its group's toggle takes the focus.
const roomFocusSelector = (roomId: string) => {
	const key = view.value ? findRoomSectionKey(view.value, roomId) : undefined;
	if (key !== undefined && isSectionCollapsed(key)) return groupToggleSelector(key);
	return roomMenuSelector(roomId);
};

const focusRoom = async (roomId: string) => {
	await nextTick();
	const key = view.value ? findRoomSectionKey(view.value, roomId) : undefined;
	if (!focusElement(roomFocusSelector(roomId)) && key !== undefined) focusElement(groupToggleSelector(key));
};

// A moved card is rendered again, and the menu that triggered the move has closed, so focus would end on the page.
const isFocusLost = () => {
	const active = document.activeElement;
	return active === null || active === document.body;
};

// Stable controls that take the focus when the intended target is gone or disabled, so it never ends on the page.
const fallbackFocusSelectors = () => [
	selection.isActive ? "[data-testid='room-selection-all'] input" : selectionStartSelector,
	roomsMenuSelector,
];

const applyPendingFocus = async () => {
	if (!pendingFocusSelector) return;
	await nextTick();
	[pendingFocusSelector, ...fallbackFocusSelectors()].some((selector) => focusElement(selector));
};

// The dialog's own focus return runs when its leave transition ends, so the target is applied again afterwards.
const onDialogAfterLeave = async () => {
	await applyPendingFocus();
	pendingFocusSelector = undefined;
};

const focusAfterDialog = async (selector: string) => {
	pendingFocusSelector = selector;
	await applyPendingFocus();
};

// Room moves
/** Rooms of the latest move, so its notification can name the new position and undo can return focus to them. */
let lastMovedRoomIds: string[] = [];
/** Rooms of the latest bulk move that changed their section. */
let lastMovedCount = 0;

const roomPosition = (roomId: string) => {
	const current = view.value;
	if (!current) return 0;
	const key = findRoomSectionKey(current, roomId);
	const sectionRooms = key === undefined ? [] : (getSectionRooms(current, key) ?? []);
	return sectionRooms.findIndex((room) => room.id === roomId) + 1;
};

// Only used without an undo notification, which already announces the move.
const announceRoomMove = (
	arrangementView: RoomArrangementView | undefined,
	command: RoomMoveCommand,
	room?: RoomItem
) => {
	if (!arrangementView || !room) return;
	const sourceKey = groupIdToSectionKey(command.sourceGroupId);
	const targetKey = groupIdToSectionKey(command.targetGroupId);
	const position = roomPosition(room.id);

	const message =
		sourceKey === targetKey
			? t("pages.rooms.groups.announce.roomReordered", { name: room.name, target: sectionLabel(targetKey), position })
			: t("pages.rooms.groups.announce.roomMoved", {
					name: room.name,
					source: sectionLabel(sourceKey),
					target: sectionLabel(targetKey),
					position,
				});
	notifyOnScreenReader(message);
};

const executeRoomMove = async (command: RoomMoveCommand) => {
	const room = roomsById.value.get(command.roomId);
	lastMovedRoomIds = [command.roomId];
	const result = await arrangementStore.moveRoom(command);
	if (result.success && !isUndoOffered.value) {
		announceRoomMove(view.value, command, room);
	}
	return result;
};

// Selected rooms are dragged onto a whole section: the heading, an empty or a collapsed group count as well. The
// section under the pointer is highlighted and takes the rooms when the drag ends (see onRoomDragEnd).
const isDraggingSelection = computed(() => isDraggingRoom.value && selection.isActive);
const dropTargetKey = ref<string>();

const sectionKeyAt = (x: number, y: number) =>
	document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop-section-key]")?.dataset.dropSectionKey;

const dragStack = useSelectedRoomsDragStack();

const trackDropTarget = (x: number, y: number) => {
	if (!isDraggingSelection.value) return;
	dropTargetKey.value = sectionKeyAt(x, y);
	dragStack.follow(selectedRoomIds.value);
};
useEventListener(document, "pointermove", (event: PointerEvent) => trackDropTarget(event.clientX, event.clientY));
useEventListener(document, "mousemove", (event: MouseEvent) => trackDropTarget(event.clientX, event.clientY));
useEventListener(
	document,
	"touchmove",
	(event: TouchEvent) => {
		const touch = event.touches[0];
		if (touch) trackDropTarget(touch.clientX, touch.clientY);
	},
	{ passive: true }
);

const onRoomDragEnd = async () => {
	const targetKey = isDraggingSelection.value ? dropTargetKey.value : undefined;
	dragStack.stop();
	isDraggingRoom.value = false;
	dropTargetKey.value = undefined;

	const current = view.value;
	if (targetKey === undefined || !current || !canEdit.value || isActing.value) return;
	const ids = [...selectedRoomIds.value];
	if (ids.length === 0 || ids.every((id) => findRoomSectionKey(current, id) === targetKey)) return;
	await moveSelectedRooms(ids, targetKey);
};

const onRoomDrop = async (drop: RoomDrop) => {
	const current = view.value;
	if (!current || !canEdit.value || isActing.value) return;
	// Dropping selected rooms is handled when the drag ends, by the section under the pointer.
	if (selection.isActive) return;
	const command = toRoomMoveCommand(current, drop);
	if (!command) return;

	const result = await executeRoomMove(command);
	if (result.success && isFocusLost()) await focusRoom(command.roomId);
};

const moveDialog = reactive<{
	isOpen: boolean;
	room?: RoomItem;
	sourceKey?: string;
	/** Set for a bulk move of selected rooms. */
	roomIds?: string[];
	isMoving: boolean;
}>({
	isOpen: false,
	isMoving: false,
});

// Same order as on the page; "Ungrouped" is always a target, also while it is empty and hidden.
const moveTargets = computed<RoomMoveTarget[]>(() => {
	const groupsById = new Map(groups.value.map((group, index) => [group.id, { group, index }]));
	return sectionOrder.value.flatMap((id): RoomMoveTarget[] => {
		if (id === null) {
			return [
				{ key: UNGROUPED_SECTION_KEY, label: t("pages.rooms.groups.ungrouped"), testId: "room-move-target-ungrouped" },
			];
		}
		const entry = groupsById.get(id);
		return entry ? [{ key: id, label: entry.group.name, testId: `room-move-target-${entry.index}` }] : [];
	});
});

// Dialogs are opened from menu items that no longer exist once closed, so focus returns to a stable trigger.
const closeMoveDialog = () => {
	if (moveDialog.isMoving) return;
	if (moveDialog.roomIds) pendingFocusSelector = selectionMoveSelector;
	else if (moveDialog.room) pendingFocusSelector = roomMenuSelector(moveDialog.room.id);
	moveDialog.isOpen = false;
};

const openMoveDialog = (room: RoomItem) => {
	const current = view.value;
	if (!current || !canEdit.value || isActing.value) return;
	const sourceKey = findRoomSectionKey(current, room.id);
	if (!sourceKey) return;

	moveDialog.room = room;
	moveDialog.sourceKey = sourceKey;
	moveDialog.roomIds = undefined;
	moveDialog.isOpen = true;
};

const onMoveDialogConfirm = async (targetKey: string) => {
	if (moveDialog.isMoving || !canEdit.value) return;
	if (moveDialog.roomIds) {
		await moveSelectedRooms(moveDialog.roomIds, targetKey);
		return;
	}
	const { room, sourceKey } = moveDialog;
	if (!room || !sourceKey || targetKey === sourceKey) return;

	moveDialog.isMoving = true;
	const result = await executeRoomMove({
		roomId: room.id,
		sourceGroupId: sectionKeyToGroupId(sourceKey),
		targetGroupId: sectionKeyToGroupId(targetKey),
		beforeRoomId: null,
	});
	moveDialog.isMoving = false;

	if (result.success || result.failure === "uncertain" || result.failure === "stale") {
		moveDialog.isOpen = false;
		// Also after a failure that closes the dialog, focus returns to the room instead of the page.
		pendingFocusSelector = roomFocusSelector(room.id);
	}
	if (result.success) await applyPendingFocus();
};

// Groups
const groupPosition = (groupId: string) => sections.value.findIndex((group) => group.id === groupId) + 1;

const toOrderId = (key: string) => sectionKeyToGroupId(key);

/** Saves the new page order; sections hidden right now keep their place between the visible ones. */
const reorderSection = async (section: RoomGroupView, newVisibleIndex: number) => {
	if (!canEdit.value) return;
	const order = moveSectionInOrder(
		sectionOrder.value,
		sections.value.map((visible) => toOrderId(visible.id)),
		toOrderId(section.id),
		newVisibleIndex
	);
	if (!order) return;

	const result = await arrangementStore.reorderSections(order, section.id);
	if (!result.success) return;
	if (!isUndoOffered.value) {
		notifyOnScreenReader(
			t("pages.rooms.groups.announce.groupMoved", { name: section.name, position: groupPosition(section.id) })
		);
	}
	await nextTick();
	focusElement(groupMenuSelector(section.id));
};

const onMoveGroup = async (section: RoomGroupView, offset: -1 | 1) => {
	const index = sections.value.findIndex((visible) => visible.id === section.id);
	if (index < 0) return;
	await reorderSection(section, index + offset);
};

let groupDragOrigin: ReturnType<typeof rememberDomPosition>;

const onGroupDragStart = (event: SortableEvent) => {
	groupDragOrigin = rememberDomPosition(event.item);
};

const onGroupDropEnd = async (event: SortableEvent) => {
	restoreDomPosition(event.item, groupDragOrigin);
	groupDragOrigin = undefined;

	const { oldIndex, newIndex } = event;
	if (oldIndex === undefined || newIndex === undefined || oldIndex === newIndex) return;
	const section = sections.value[oldIndex];
	if (section) await reorderSection(section, newIndex);
};

// Not blocked while another change is saved: the store shows the new state at once and persists it afterwards.
const onToggleGroup = async (group: RoomGroupView, collapsed: boolean) => {
	const isApplied = await arrangementStore.requestGroupCollapsed(group.id, collapsed);
	if (isApplied) {
		notifyOnScreenReader(
			t(collapsed ? "pages.rooms.groups.announce.collapsed" : "pages.rooms.groups.announce.expanded", {
				name: group.name,
			})
		);
	}
};

// Create / rename
const nameDialog = reactive<{
	isOpen: boolean;
	mode: "create" | "rename";
	groupId?: string;
	initialName: string;
	isSaving: boolean;
	serverError?: RoomGroupNameErrorReason;
	/** Control that opened the create dialog; it gets focus back when the dialog is cancelled. */
	returnFocusSelector?: string;
}>({ isOpen: false, mode: "create", initialName: "", isSaving: false });

const onboardingAddSelector = "[data-testid='room-groups-onboarding-add']";

const openCreateDialog = (returnFocusSelector: string = roomsMenuSelector) => {
	Object.assign(nameDialog, {
		mode: "create",
		groupId: undefined,
		initialName: "",
		serverError: undefined,
		returnFocusSelector,
	});
	nameDialog.isOpen = true;
};

const openRenameDialog = (group: RoomGroupView) => {
	if (!canEdit.value) return;
	Object.assign(nameDialog, { mode: "rename", groupId: group.id, initialName: group.name, serverError: undefined });
	nameDialog.isOpen = true;
};

const closeNameDialog = () => {
	if (nameDialog.isSaving) return;
	pendingFocusSelector =
		nameDialog.mode === "rename" && nameDialog.groupId
			? groupMenuSelector(nameDialog.groupId)
			: (nameDialog.returnFocusSelector ?? roomsMenuSelector);
	nameDialog.isOpen = false;
};

const onNameSubmit = async (name: string) => {
	if (nameDialog.isSaving || !canEdit.value) return;
	if (nameDialog.mode === "rename" && name === nameDialog.initialName) {
		closeNameDialog();
		return;
	}
	nameDialog.isSaving = true;
	const groupId = nameDialog.groupId;
	const result =
		nameDialog.mode === "rename" && groupId !== undefined
			? await arrangementStore.renameGroup(groupId, name)
			: await arrangementStore.createGroup(name);
	nameDialog.isSaving = false;

	if (!result.success) {
		if (result.failure === "name") nameDialog.serverError = result.nameError;
		return;
	}

	const targetGroupId = result.createdGroupId ?? groupId;
	const savedName = result.arrangement.groups.find((group) => group.id === targetGroupId)?.name ?? name;
	nameDialog.isOpen = false;
	notifySuccess(
		t(nameDialog.mode === "create" ? "pages.rooms.groups.announce.created" : "pages.rooms.groups.announce.renamed", {
			name: savedName,
		})
	);
	if (targetGroupId) {
		if (result.createdGroupId) await showNewGroup(result.createdGroupId);
		await focusAfterDialog(headingSelector(targetGroupId));
	}
};

// A new group is added at the end of the list, usually out of sight: it is scrolled into view and briefly highlighted.
const NEW_GROUP_HIGHLIGHT_MS = 2600;
const newGroupId = ref<string>();
let newGroupTimer: ReturnType<typeof setTimeout> | undefined;
const showNewGroup = async (groupId: string) => {
	clearTimeout(newGroupTimer);
	newGroupId.value = groupId;
	newGroupTimer = setTimeout(() => (newGroupId.value = undefined), NEW_GROUP_HIGHLIGHT_MS);
	await nextTick();
	document
		.getElementById(`room-group-${groupId}`)
		?.scrollIntoView({ block: "center", behavior: reducedMotion.value === "reduce" ? "auto" : "smooth" });
};
onBeforeUnmount(() => clearTimeout(newGroupTimer));

// Delete
const deleteDialog = reactive<{ isOpen: boolean; group?: RoomGroupView; isDeleting: boolean }>({
	isOpen: false,
	isDeleting: false,
});

const getFocusSelectorAfterDelete = (groupId: string) => {
	const remaining = groups.value.filter((group) => group.id !== groupId);
	const index = groups.value.findIndex((group) => group.id === groupId);
	const neighbour = remaining[index] ?? remaining[index - 1];
	if (neighbour) return headingSelector(neighbour.id);
	return roomsMenuSelector;
};

// The undo snackbar shows and announces the result, with or without confirmation dialog.
const performDelete = async (group: RoomGroupView, disableFutureConfirmation: boolean, withDialog: boolean) => {
	if (deleteDialog.isDeleting || !canEdit.value) return;
	const focusSelector = getFocusSelectorAfterDelete(group.id);
	deleteDialog.isDeleting = true;
	const result = await arrangementStore.deleteGroup(group.id, disableFutureConfirmation);
	deleteDialog.isDeleting = false;

	if (!result.success) {
		if (result.failure === "busy") return;
		// The menu item that started the deletion is gone: focus returns to the group, or a fallback if it no longer exists.
		pendingFocusSelector = groupMenuSelector(group.id);
		if (withDialog) {
			deleteDialog.isOpen = false;
		} else {
			await applyPendingFocus();
			pendingFocusSelector = undefined;
		}
		return;
	}

	deleteDialog.isOpen = false;
	if (withDialog) {
		await focusAfterDialog(focusSelector);
	} else {
		focusElement(focusSelector);
	}
};

const closeDeleteDialog = () => {
	if (deleteDialog.isDeleting) return;
	if (deleteDialog.group) pendingFocusSelector = groupMenuSelector(deleteDialog.group.id);
	deleteDialog.isOpen = false;
};

const requestDelete = (group: RoomGroupView) => {
	if (!canEdit.value) return;
	if (confirmGroupDeletion.value) {
		deleteDialog.group = group;
		deleteDialog.isOpen = true;
		return;
	}
	performDelete(group, false, false);
};

const onDeleteConfirm = (disableFutureConfirmation: boolean) => {
	if (deleteDialog.group) {
		performDelete(deleteDialog.group, disableFutureConfirmation, true);
	}
};

// Onboarding while no group exists
// Shown on every visit until "Nicht mehr anzeigen" is checked (SVSDEV-582), also once groups exist; grouping needs at
// least two rooms.
const isOnboardingVisible = computed(() => {
	const current = view.value;
	if (current === undefined || isOnboardingDismissed.value) return false;
	const roomCount = current.ungrouped.length + current.groups.reduce((sum, group) => sum + group.rooms.length, 0);
	return roomCount >= 2;
});

const dismissOnboarding = async () => {
	await arrangementStore.dismissOnboarding();
	await nextTick();
	if (!focusElement(roomsMenuSelector)) focusElement(selectionStartSelector);
};

// Selection of several rooms
const selection = reactive<{ isActive: boolean; roomIds: string[] }>({ isActive: false, roomIds: [] });
const selectedIdSet = computed(() => new Set(selection.roomIds));

const emit = defineEmits<{
	/** Lets the page disable header actions that would interfere with a running selection. */
	"selection-change": [isActive: boolean];
}>();

watch(
	() => selection.isActive,
	(isActive) => emit("selection-change", isActive)
);

const arrangeableRoomIds = computed(() => {
	const current = view.value;
	if (!current) return [];
	return [...current.ungrouped, ...current.groups.flatMap((group) => group.rooms)]
		.filter((room) => room.allowedOperations?.arrangeRooms === true)
		.map((room) => room.id);
});

// Display order, so the rooms keep their relative order in the target.
const selectedRoomIds = computed(() =>
	sections.value
		.flatMap((section) => section.rooms)
		.filter((room) => room.allowedOperations?.arrangeRooms === true && selectedIdSet.value.has(room.id))
		.map((room) => room.id)
);

const startSelection = async () => {
	if (!isReady.value || isActing.value || selection.isActive) return;
	removeUndo();
	selection.roomIds = [];
	selection.isActive = true;
	notifyOnScreenReader(t("pages.rooms.groups.selection.started"));
	await nextTick();
	focusElement("[data-testid='room-selection-all'] input");
};

const endSelection = async () => {
	if (!selection.isActive || isActing.value) return;
	selection.isActive = false;
	selection.roomIds = [];
	await nextTick();
	if (!focusElement(selectionStartSelector)) focusElement(roomsMenuSelector);
};

const onSelectAll = (roomIds: string[], selected: boolean) => {
	if (isActing.value) return;
	const ids = new Set(roomIds);
	const others = selection.roomIds.filter((id) => !ids.has(id));
	selection.roomIds = selected ? [...others, ...roomIds] : others;
};

const onSelectRoom = (roomId: string, selected: boolean) => {
	if (isActing.value) return;
	const others = selection.roomIds.filter((id) => id !== roomId);
	selection.roomIds = selected ? [...others, roomId] : others;
};

const openBulkMoveDialog = () => {
	const roomIds = selectedRoomIds.value;
	if (roomIds.length === 0 || roomIds.length > MAX_BULK_MOVE_ROOMS || !canEdit.value) return;
	// When all rooms come from the same section, it is their current location and cannot be chosen.
	const current = view.value;
	const sourceKeys = new Set(roomIds.map((id) => (current ? findRoomSectionKey(current, id) : undefined)));
	const [sourceKey] = sourceKeys;
	moveDialog.room = undefined;
	moveDialog.sourceKey = sourceKeys.size === 1 ? sourceKey : undefined;
	moveDialog.roomIds = [...roomIds];
	moveDialog.isOpen = true;
};

const moveSelectedRooms = async (roomIds: string[], targetKey: string) => {
	if (moveDialog.isMoving || !canEdit.value) return;
	if (roomIds.length > MAX_BULK_MOVE_ROOMS) {
		notifyWarning(t("pages.rooms.groups.selection.moveLimit", { max: MAX_BULK_MOVE_ROOMS }));
		return;
	}
	moveDialog.isMoving = true;
	lastMovedRoomIds = [...roomIds];
	// Rooms that are already in the target only change their order; the notification counts the others.
	const current = view.value;
	lastMovedCount = roomIds.filter((id) => (current ? findRoomSectionKey(current, id) : undefined) !== targetKey).length;
	const result = await arrangementStore.moveRooms(roomIds, sectionKeyToGroupId(targetKey));
	moveDialog.isMoving = false;

	if (result.success || result.failure === "uncertain" || result.failure === "stale") {
		moveDialog.isOpen = false;
		pendingFocusSelector = selectionMoveSelector;
	}
	if (result.success) {
		pendingFocusSelector = undefined;
		await endSelection();
	}
};

// Archive and delete, for one room from its card menu or for the selection
type RoomAction = "archiveRoom" | "deleteRoom";
const isActing = ref(false);
const runningOperation = ref<RoomAction>();
const isArchiveEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED === true);

const permittedForAll = (operation: RoomAction, ids: string[]) =>
	ids.every((id) => roomsById.value.get(id)?.allowedOperations?.[operation] === true);

const canActOn = (operation: RoomAction, ids: string[]) =>
	!isActing.value &&
	canEdit.value &&
	ids.length > 0 &&
	(operation === "deleteRoom" || isArchiveEnabled.value) &&
	permittedForAll(operation, ids);

const showOwnerHint = computed(
	() =>
		!permittedForAll("deleteRoom", selectedRoomIds.value) ||
		(isArchiveEnabled.value && !permittedForAll("archiveRoom", selectedRoomIds.value))
);

// Requests run one after another; the selection keeps the rooms that could not be changed.
// A bulk action reports one summary instead of an error per room.
// Resolves to the rooms that were changed.
const runRoomAction = async (operation: RoomAction, ids: string[], options: { silent?: boolean } = {}) => {
	const completed: string[] = [];
	isActing.value = true;
	runningOperation.value = operation;
	try {
		for (const id of ids) {
			const result = await roomStore[operation](id, options);
			if (result.success) {
				completed.push(id);
				selection.roomIds = selection.roomIds.filter((selected) => selected !== id);
			}
		}
		if (completed.length > 0) await arrangementStore.loadOverview();
	} finally {
		runningOperation.value = undefined;
		isActing.value = false;
	}
	return completed;
};

const archiveResultKeys = { done: "archived", partial: "archivedPartial", failed: "archiveFailed" } as const;

// Restores exactly the rooms that were archived; the overview is reloaded so they appear again.
const undoArchive = async (roomIds: string[]) => {
	const restored: string[] = [];
	for (const id of roomIds) {
		const { success } = await roomStore.unarchiveRoom(id, { silent: true });
		if (success) restored.push(id);
	}
	if (restored.length > 0) await arrangementStore.loadOverview();
	const count = restored.length;
	if (count === roomIds.length) notifySuccess(t("pages.rooms.archived.restore.success", { count }, count));
	else if (count > 0) notifyWarning(t("pages.rooms.archived.restore.partial", { count, total: roomIds.length }));
	else notifyError(t("pages.rooms.groups.selection.restoreFailed", { count: roomIds.length }, roomIds.length));
	if (restored[0]) await focusRoom(restored[0]);
};

// Archived rooms leave the page, so a mis-click on "Alle" must be easy to revert.
const notifyArchived = (text: string, roomIds: string[], status: "success" | "warning" = "success") =>
	useNotificationStore().notify({
		text,
		status,
		duration: 10000,
		action: { text: t("common.actions.undo"), handler: () => undoArchive(roomIds) },
	});

// One summary for the whole selection; the archived part can be undone, the failed rooms stay selected.
const notifyArchiveResult = (completed: string[], total: number) => {
	const key = (name: string) => `pages.rooms.groups.selection.${name}`;
	const count = completed.length;
	if (count === total) notifyArchived(t(key(archiveResultKeys.done), { count }, count), completed);
	else if (count > 0) notifyArchived(t(key(archiveResultKeys.partial), { count, total }), completed, "warning");
	else notifyError(t(key(archiveResultKeys.failed), { count: total }, total));
};

// Deleting asks for confirmation first. The rooms then disappear at once and are only deleted after a delay, unless the
// deletion is undone from its notification. Once decided, the arrangement is loaded again.
// Focus returns to the control that asked when the deletion is cancelled, and moves on once it is confirmed.
const roomDeleteDialog = reactive<{
	isOpen: boolean;
	roomName: string;
	roomCount: number;
	focus?: { cancel: string; confirm: string };
	resolve?: (confirmed: boolean) => void;
}>({ isOpen: false, roomName: "", roomCount: 1 });

const confirmDeletion = (ids: string[], focus: { cancel: string; confirm: string }) => {
	roomDeleteDialog.resolve?.(false);
	return new Promise<boolean>((resolve) => {
		Object.assign(roomDeleteDialog, {
			isOpen: true,
			roomName: roomsById.value.get(ids[0])?.name ?? "",
			roomCount: ids.length,
			focus,
			resolve,
		});
	});
};

const closeRoomDeleteDialog = (confirmed: boolean) => {
	const { resolve, focus } = roomDeleteDialog;
	pendingFocusSelector = confirmed ? focus?.confirm : focus?.cancel;
	Object.assign(roomDeleteDialog, { isOpen: false, focus: undefined, resolve: undefined });
	resolve?.(confirmed);
};

const scheduleDeletion = async (ids: string[]) => {
	const targets = ids.flatMap((id) => {
		const room = roomsById.value.get(id);
		return room ? [{ id, name: room.name }] : [];
	});
	const outcome = await roomStore.scheduleDeletion(targets);
	if (outcome.deleted.length > 0) await arrangementStore.loadOverview({ silent: true });
	return outcome;
};

const actOnSelection = async (operation: RoomAction) => {
	const ids = [...selectedRoomIds.value];
	if (!canActOn(operation, ids)) return;

	if (operation === "deleteRoom") {
		const focus = { cancel: selectionDeleteSelector, confirm: selectionStartSelector };
		if (!(await confirmDeletion(ids, focus))) return;
		await endSelection();
		const outcome = await scheduleDeletion(ids);
		if (outcome.undone && ids[0]) await focusRoom(ids[0]);
		return;
	}
	const completed = await runRoomAction(operation, ids, { silent: true });
	notifyArchiveResult(completed, ids.length);
	if (completed.length === ids.length) await endSelection();
};

// The card disappears, so focus moves to its neighbour, else to its section.
const focusSelectorAfterRemoval = (roomId: string) => {
	const current = view.value;
	const key = current ? findRoomSectionKey(current, roomId) : undefined;
	if (!current || key === undefined) return roomsMenuSelector;
	const sectionRooms = getSectionRooms(current, key) ?? [];
	const index = sectionRooms.findIndex((room) => room.id === roomId);
	const neighbour = sectionRooms[index + 1] ?? sectionRooms[index - 1];
	if (neighbour) return roomMenuSelector(neighbour.id);
	return groupMenuSelector(key);
};

const focusAfterRemoval = async (selector: string) => {
	await nextTick();
	if (!focusElement(selector)) focusElement(selectionStartSelector);
};

const deleteSingleRoom = async (room: RoomItem) => {
	if (!canActOn("deleteRoom", [room.id])) return;
	const focusSelector = focusSelectorAfterRemoval(room.id);
	if (!(await confirmDeletion([room.id], { cancel: roomMenuSelector(room.id), confirm: focusSelector }))) return;

	const deletion = scheduleDeletion([room.id]);
	await focusAfterRemoval(focusSelector);
	if ((await deletion).undone) await focusRoom(room.id);
};

// Same feedback as archiving from the room page, including its undo.
const archiveSingleRoom = async (room: RoomItem) => {
	if (!canActOn("archiveRoom", [room.id])) return;

	const focusSelector = focusSelectorAfterRemoval(room.id);
	if ((await runRoomAction("archiveRoom", [room.id])).length === 0) return;
	useNotificationStore().notify({
		text: t("pages.rooms.archive.success", { roomName: room.name }),
		status: "success",
		duration: 10000,
		action: {
			text: t("common.actions.undo"),
			handler: async () => {
				const { success } = await roomStore.unarchiveRoom(room.id);
				if (!success) return;
				await arrangementStore.loadOverview();
				await focusRoom(room.id);
			},
		},
	});
	await focusAfterRemoval(focusSelector);
};

// Undo: offered through the success notification with an undo action that archiving uses as well.
// It stays until it is closed or a later change ends the offer, so there is enough time to reach it.
let removeUndoNotification: (() => void) | undefined;

const sectionName = (name: string | null) => name ?? t("pages.rooms.groups.ungrouped");

// Group names are unique; a reorder of "Ungrouped" is described without a name.
const findMovedSection = (groupId: string | null) =>
	sections.value.find((section) => section.id === (groupId ?? UNGROUPED_SECTION_KEY));

const describeUndo = (description: RoomArrangementUndoDescription, roomIds: string[]) => {
	switch (description.kind) {
		case "moveRoom": {
			const position = roomIds[0] ? roomPosition(roomIds[0]) : 0;
			if (description.reordered && position > 0) {
				return t("pages.rooms.groups.announce.roomReordered", {
					name: description.roomName,
					target: sectionName(description.targetName),
					position,
				});
			}
			if (description.reordered) return t("pages.rooms.groups.undo.roomReordered", { name: description.roomName });
			return t(
				description.targetCollapsed
					? "pages.rooms.groups.notification.movedIntoCollapsed"
					: "pages.rooms.groups.undo.roomMoved",
				{ name: description.roomName, target: sectionName(description.targetName) }
			);
		}
		case "moveRooms": {
			const count = Math.min(lastMovedCount || description.count, description.count);
			return t(
				description.targetCollapsed
					? "pages.rooms.groups.notification.roomsMovedIntoCollapsed"
					: "pages.rooms.groups.undo.roomsMoved",
				{ count, target: sectionName(description.targetName) },
				count
			);
		}
		case "deleteGroup":
			return t(
				description.roomCount > 0 ? "pages.rooms.groups.announce.deleted" : "pages.rooms.groups.announce.deletedEmpty",
				{
					name: description.groupName,
				}
			);
		case "reorderGroups": {
			const section = findMovedSection(description.groupId);
			if (!section) return t("pages.rooms.groups.undo.groupMoved", { name: sectionName(description.groupName) });
			return t("pages.rooms.groups.announce.groupMoved", {
				name: section.name,
				position: groupPosition(section.id),
			});
		}
	}
};

// The undo action in the notification disappears, so focus goes to what was restored.
const focusAfterUndo = async (description: RoomArrangementUndoDescription, roomIds: string[]) => {
	await nextTick();
	switch (description.kind) {
		case "moveRoom":
		case "moveRooms":
			if (roomIds[0]) await focusRoom(roomIds[0]);
			return;
		case "deleteGroup": {
			const group = groups.value.find((candidate) => candidate.name === description.groupName);
			if (group) focusElement(headingSelector(group.id));
			return;
		}
		case "reorderGroups": {
			const section = findMovedSection(description.groupId);
			if (section) focusElement(groupMenuSelector(section.id));
			return;
		}
	}
};

const onUndo = async (description: RoomArrangementUndoDescription, roomIds: string[]) => {
	const isUndone = await arrangementStore.undo();
	// Refused, e.g. while another change is saved: the notification was already closed, so it is offered again.
	if (!isUndone && isUndoOffered.value) showUndoNotification();
	if (!isUndone) {
		await focusAfterClose(description, roomIds);
		return;
	}
	notifyOnScreenReader(t("pages.rooms.groups.undo.done"));
	await focusAfterUndo(description, roomIds);
};

const removeUndo = () => {
	removeUndoNotification?.();
	removeUndoNotification = undefined;
};

// Closing the notification removes its buttons; focus goes to what the change was about instead of the page.
const focusAfterClose = async (description: RoomArrangementUndoDescription, roomIds: string[]) => {
	await nextTick();
	switch (description.kind) {
		case "moveRoom":
		case "moveRooms":
			if (roomIds[0]) await focusRoom(roomIds[0]);
			return;
		case "deleteGroup":
			focusElement(roomsMenuSelector);
			return;
		case "reorderGroups": {
			const section = findMovedSection(description.groupId);
			if (section) focusElement(groupMenuSelector(section.id));
			return;
		}
	}
};

// After a move into a group created in the move dialog, undo only reverts the move; the new, empty group remains.
const showUndoNotification = () => {
	removeUndo();
	const description = undoDescription.value;
	if (!isUndoOffered.value || !description) return;
	const roomIds = description.kind === "moveRoom" || description.kind === "moveRooms" ? [...lastMovedRoomIds] : [];
	const remove = useNotificationStore().notify({
		text: describeUndo(description, roomIds),
		status: "success",
		autoClose: false,
		action: { text: t("common.actions.undo"), handler: () => onUndo(description, roomIds) },
		onClose: () => {
			if (removeUndoNotification === remove) removeUndoNotification = undefined;
			void focusAfterClose(description, roomIds);
		},
	});
	removeUndoNotification = remove;
};

// Mouse and touch users who carry on elsewhere no longer need the offer; keyboard users keep it until they act.
const isInsideNotification = (target: EventTarget | null) =>
	target instanceof Element && target.closest(".alert-wrapper, .alert-wrapper-mobile") !== null;
// Only mouse presses: on touch screens a pointerdown also starts scrolling, e.g. to look where the rooms went.
useEventListener(document, "pointerdown", (event: PointerEvent) => {
	if (event.pointerType !== "mouse" || event.target === document.documentElement) return;
	if (removeUndoNotification && !isInsideNotification(event.target)) removeUndo();
});

watch(undoId, showUndoNotification);

// A later change ends the undo offer, so its notification must not stay clickable.
watch(isUndoOffered, (offered) => {
	if (!offered && !isUndoing.value) removeUndo();
});

// Notifications appear below the sticky selection bar instead of covering its buttons.
const ALERT_TOP_PROPERTY = "--alert-wrapper-top";
onMounted(() =>
	document.documentElement.style.setProperty(
		ALERT_TOP_PROPERTY,
		"calc(var(--topbar-height, 0px) + var(--room-selection-toolbar-height, 56px) + 8px)"
	)
);

// Leaving the page ends the offer: the notification would otherwise outlive the arrangement it refers to.
onBeforeUnmount(() => {
	document.documentElement.style.removeProperty(ALERT_TOP_PROPERTY);
	removeUndo();
	arrangementStore.dismissUndo();
	roomDeleteDialog.resolve?.(false);
});

defineExpose({ openCreateDialog, startSelection });
</script>

<style scoped>
/* The selected rooms travel with the dragged one; they stay in place, dimmed, until they are dropped. */
.room-grouped-overview--dragging-selection :deep(.room-grid-item--selected) {
	opacity: 0.5;
}

/* Scrolling a focused room or control into view keeps it clear of the top bar and the sticky selection bar. Set only
   here: on the sticky bar itself it would scroll the page whenever one of its buttons gets focus. */
.room-group-list :is(a, button, input, [tabindex]) {
	scroll-margin-top: calc(var(--topbar-height, 0px) + var(--room-selection-toolbar-height, 56px) + 8px);
}

@media (max-height: 500px) {
	.room-group-list :is(a, button, input, [tabindex]) {
		scroll-margin-top: calc(var(--topbar-height, 0px) + 8px);
	}
}

.room-group-list {
	display: flex;
	flex-direction: column;
}

.room-grouped-overview :deep(.room-group-section) {
	margin-bottom: 32px;
}

.room-grouped-overview :deep(.room-group-section--collapsed) {
	margin-bottom: 8px;
}
</style>

<style>
/* The stack behind the dragged card when several selected rooms are dragged (useSelectedRoomsDragStack). */
.room-drag-stack {
	position: fixed;
	z-index: 99999;
	pointer-events: none;
}

.room-drag-stack__layer {
	position: absolute;
	inset: 0;
	margin: 0;
	opacity: 1 !important;
	box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
	transition: transform 200ms cubic-bezier(0.2, 0, 0, 1);
}

.room-drag-stack--gathered .room-drag-stack__layer--1 {
	transform: translate(8px, 8px) rotate(2.5deg);
}

.room-drag-stack--gathered .room-drag-stack__layer--2 {
	transform: translate(16px, 14px) rotate(-2deg);
}

@media (prefers-reduced-motion: reduce) {
	.room-drag-stack__layer {
		transition: none;
	}
}
</style>

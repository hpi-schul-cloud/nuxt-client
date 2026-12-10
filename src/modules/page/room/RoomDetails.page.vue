<template>
	<DefaultWireframe max-width="full" main-with-bottom-padding :breadcrumbs="breadcrumbs" :fab-items="fabAction">
		<template #header>
			<div class="d-flex align-center">
				<h1 data-testid="room-title">{{ roomTitle }}</h1>
				<VChip v-if="room.isArchived" size="small" class="ml-2" data-testid="archived-room-chip">
					{{ t("pages.rooms.archived.chip") }}
				</VChip>
				<RoomMenu
					class="pt-1"
					:room-name="room.name"
					:is-archived="room.isArchived"
					@room:move="openMoveDialog"
					@room:edit="onEdit"
					@room:manage-members="onManageMembers"
					@room:copy="onCopy"
					@room:share="onShare"
					@room:delete="onDeleteRequested"
					@room:leave="onLeaveRoom"
					@room:archive="onArchive"
					@room:unarchive="onUnarchive"
				/>
			</div>
		</template>
		<InfoAlert v-if="room.isArchived" class="mb-6" data-testid="archived-room-info">
			{{ t("pages.roomDetails.archived.info") }}
		</InfoAlert>
		<EmptyState
			v-if="visibleBoards.length === 0"
			data-testid="empty-state-room-details"
			:title="t('pages.roomDetails.emptyState')"
		>
			<template #media>
				<LearningContentEmptyStateSvg />
			</template>
		</EmptyState>
		<RoomBoardGrid
			:room-id="room.id"
			:boards="visibleBoards"
			@update:board-visibility="onUpdateBoardVisibility"
			@delete:board="onDeleteBoard"
			@duplicate:board="onDuplicateBoard"
		/>
		<SelectBoardLayoutDialog
			v-if="allowedOperations.editContent"
			v-model="boardLayoutDialogIsOpen"
			@select="onCreateBoard"
		/>
		<RoomMoveDialog
			v-model="isMoveOpen"
			:room-name="room.name"
			:targets="moveTargets"
			:current-key="moveSource"
			:is-moving="isMoving"
			@confirm="moveToGroup"
			@cancel="isMoveOpen = false"
			@after-leave="onMoveDialogAfterLeave"
		/>
		<RoomDeleteDialog
			v-model="isDeleteOpen"
			:room-name="room.name"
			@confirm="onDelete"
			@cancel="isDeleteOpen = false"
			@after-leave="onMoveDialogAfterLeave"
		/>
		<BoardImportDialog
			v-if="canImportBoard"
			v-model="boardImportDialogIsOpen"
			:target-type="BoardImportTargetType.ROOM"
			:target-id="room.id"
			@imported="fetchRoomAndBoards(room.id)"
		/>
		<LeaveRoomProhibitedDialog v-model="isLeaveRoomProhibitedDialogOpen" />
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { BoardLayout } from "@/types/board/Board";
import { RoomDetails } from "@/types/room/Room";
import { ShareTokenParentType } from "@/types/sharing/Token";
import { askConfirmation } from "@/utils/confirmation-dialog.utils";
import { buildPageTitle } from "@/utils/pageTitle";
import { BoardImportTargetType } from "@api-board-import";
import { RoomBoardItemResponse } from "@api-server";
import { notifySuccess, useAppStoreRefs, useNotificationStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { useRoomAllowedOperations, useRoomArrangementStore, useRoomDetailsStore, useRoomStore } from "@data-room";
import { BoardImportDialog } from "@feature-board-import";
import { useCopyFlow } from "@feature-copy";
import {
	findRoomSectionKey,
	RoomBoardGrid,
	RoomDeleteDialog,
	RoomMenu,
	RoomMoveDialog,
	sectionKeyToGroupId,
	UNGROUPED_SECTION_KEY,
} from "@feature-room";
import { useShareFlow } from "@feature-share";
import { mdiImport, mdiPlus, mdiViewGridPlusOutline } from "@icons/material";
import { InfoAlert } from "@ui-alert";
import { EmptyState, LearningContentEmptyStateSvg } from "@ui-empty-state";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { LeaveRoomProhibitedDialog, SelectBoardLayoutDialog } from "@ui-room-details";
import { FabAction } from "@ui-speed-dial-menu";
import { useTitle } from "@vueuse/core";
import { storeToRefs } from "pinia";
import { computed, ComputedRef, onMounted, ref, toRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const props = defineProps<{ room: RoomDetails }>();
const room = toRef(props, "room");

const router = useRouter();
const { t } = useI18n();

const roomDetailsStore = useRoomDetailsStore();
const arrangementStore = useRoomArrangementStore();
const isMoveOpen = ref(false);
const isMoving = ref(false);
const moveSource = computed(() =>
	arrangementStore.view ? findRoomSectionKey(arrangementStore.view, room.value.id) : undefined
);
// In page order, like the sections of the rooms overview.
const moveTargets = computed(() =>
	arrangementStore.sectionOrder.map((groupId) => {
		if (groupId === null) {
			return {
				key: UNGROUPED_SECTION_KEY,
				label: t("pages.rooms.groups.ungrouped"),
				testId: "room-move-target-ungrouped",
			};
		}
		const index = arrangementStore.groups.findIndex((group) => group.id === groupId);
		return { key: groupId, label: arrangementStore.groups[index].name, testId: `room-move-target-${index}` };
	})
);
const openMoveDialog = async () => {
	await arrangementStore.loadOverview();
	if (arrangementStore.canEdit && moveSource.value) isMoveOpen.value = true;
};
const moveToGroup = async (target: string) => {
	const source = moveSource.value;
	if (isMoving.value || !source || target === source || !allowedOperations.value.arrangeRooms) return;
	// Also a group the dialog has just created: it is part of the targets by now.
	const targetLabel = moveTargets.value.find((item) => item.key === target)?.label ?? "";
	isMoving.value = true;
	const result = await arrangementStore.moveRoom({
		roomId: room.value.id,
		sourceGroupId: sectionKeyToGroupId(source),
		targetGroupId: sectionKeyToGroupId(target),
		beforeRoomId: null,
	});
	// Changed together with closing, so a failed move is only reported in the dialog when it stays open.
	isMoving.value = false;
	if (result.success || result.failure === "uncertain" || result.failure === "stale") {
		isMoveOpen.value = false;
	}
	if (result.success) {
		// No undo on this page: the offer would otherwise surface later on the rooms overview.
		arrangementStore.dismissUndo();
		notifySuccess(t("pages.rooms.groups.undo.roomMoved", { name: room.value.name, target: targetLabel }));
	}
};
// The menu item that opened the dialog is gone, so focus returns to the room menu instead of the page. Checked again
// after the next frame: the dialog's own focus return may still run after its leave transition.
const onMoveDialogAfterLeave = () => {
	const returnFocusIfLost = () => {
		const active = document.activeElement;
		if (active === null || active === document.body) {
			document.querySelector<HTMLElement>("[data-testid='room-menu']")?.focus();
		}
	};
	returnFocusIfLost();
	requestAnimationFrame(returnFocusIfLost);
};
const { leaveRoom, deleteRoom, scheduleDeletion, archiveRoom, unarchiveRoom } = useRoomStore();

const { roomBoards, room: currentRoom } = storeToRefs(roomDetailsStore);
const { createBoard, updateBoardVisibility, deleteBoard, fetchRoomAndBoards } = roomDetailsStore;

const isLeaveRoomProhibitedDialogOpen = ref(false);

const pageTitle = computed(() => buildPageTitle(room.value.name, t("pages.roomDetails.title")));
useTitle(pageTitle);

const { allowedOperations } = useRoomAllowedOperations();

const visibleBoards = computed(() =>
	roomBoards.value?.filter((board) =>
		board.isVisible ? allowedOperations.value.viewContent : allowedOperations.value.viewDraftContent
	)
);

const roomTitle = computed(() => room.value.name);

const boardLayoutDialogIsOpen = ref(false);
const boardImportDialogIsOpen = ref(false);

const canImportBoard = computed(
	() => useEnvConfig().value.FEATURE_BOARD_IMPORT_ENABLED && allowedOperations.value.editContent
);

const groupingEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_GROUPING_ENABLED);
// Only for the group in the breadcrumb: a failure must not be reported on this page.
onMounted(() => {
	if (groupingEnabled.value && !room.value.isArchived && !arrangementStore.isReady && !arrangementStore.isLoading)
		void arrangementStore.loadOverview({ silent: true });
});
const roomGroup = computed(() =>
	groupingEnabled.value && !room.value.isArchived
		? arrangementStore.groups.find((group) => group.roomIds.includes(room.value.id))
		: undefined
);
const breadcrumbs: ComputedRef<Breadcrumb[]> = computed(() => [
	{
		title: t("pages.rooms.title"),
		to: "/rooms",
	},
	...(room.value.isArchived
		? [
				{
					title: t("pages.rooms.archived.title"),
					to: "/rooms/archive",
				},
			]
		: []),
	...(roomGroup.value ? [{ title: roomGroup.value.name, to: "/rooms#room-group-" + roomGroup.value.id }] : []),
	{
		title: roomTitle.value,
		disabled: true,
	},
]);

const openBoardLayoutDialog = () => {
	boardLayoutDialogIsOpen.value = true;
};

const fabAction = computed<FabAction[] | undefined>(() => {
	if (!allowedOperations.value.editContent) return undefined;

	const primaryAction = {
		icon: mdiPlus,
		label: t("pages.roomDetails.fab.add.board"),
		dataTestId: "add-content-button",
	};

	if (!canImportBoard.value) {
		return [{ ...primaryAction, clickHandler: openBoardLayoutDialog }];
	}

	// With more than one item, the first item only opens the menu.
	return [
		primaryAction,
		{
			icon: mdiViewGridPlusOutline,
			label: t("pages.roomDetails.fab.add.newBoard"),
			dataTestId: "create-board-button",
			clickHandler: openBoardLayoutDialog,
		},
		{
			icon: mdiImport,
			label: t("feature-board-import.title"),
			dataTestId: "import-board-button",
			clickHandler: () => {
				boardImportDialogIsOpen.value = true;
			},
		},
	];
});

const onEdit = () => {
	router.push({
		name: "room-edit",
		params: {
			id: room.value.id,
		},
	});
};

const onManageMembers = () => {
	router.push({
		name: "room-members",
		params: {
			id: room.value.id,
		},
	});
};

const { executeCopyRoom } = useCopyFlow();

const onCopy = async () => {
	if (!allowedOperations.value.copyRoom) {
		return;
	}

	const { result: copyResult } = await executeCopyRoom(room.value.id);
	if (copyResult?.id) {
		await router.replace({ name: "room-details", params: { id: copyResult.id } });
	}
};

const refreshRoomIfStillOpen = async (roomId: string) => {
	if (currentRoom.value?.id === roomId) {
		await fetchRoomAndBoards(roomId);
	}
};

const onArchive = async () => {
	const roomId = room.value.id;
	const { success } = await archiveRoom(roomId);
	if (!success) return;

	useNotificationStore().notify({
		text: t("pages.rooms.archive.success", { roomName: room.value.name }),
		status: "success",
		duration: 10000,
		action: {
			text: t("common.actions.undo"),
			handler: async () => {
				const { success } = await unarchiveRoom(roomId);
				if (success) await refreshRoomIfStillOpen(roomId);
			},
		},
	});
	await fetchRoomAndBoards(roomId);
};

const onUnarchive = async () => {
	const roomId = room.value.id;
	const { success } = await unarchiveRoom(roomId);
	if (!success) return;

	notifySuccess(t("pages.rooms.archived.restore.success", { count: 1 }, 1));
	await fetchRoomAndBoards(roomId);
};

const { executeShare } = useShareFlow();

const onShare = () => {
	if (allowedOperations.value.shareRoom) {
		executeShare({
			id: room.value.id,
			type: ShareTokenParentType.ROOM,
		});
	}
};

// With room grouping this page asks, the room disappears at once and is deleted after a delay; its notification offers
// to undo it on the next page. Without it, the RoomMenu has asked and the deletion is final.
const isDeleteOpen = ref(false);

const onDeleteRequested = () => {
	if (!allowedOperations.value.deleteRoom) return;
	if (groupingEnabled.value) isDeleteOpen.value = true;
	else void onDelete();
};

const onDelete = async () => {
	isDeleteOpen.value = false;
	if (!allowedOperations.value.deleteRoom) return;

	const { id, name, isArchived } = room.value;
	if (groupingEnabled.value) void scheduleDeletion([{ id, name }]);
	else await deleteRoom(id);
	router.push({ name: isArchived ? "rooms-archive" : "rooms" });
};

const { user } = useAppStoreRefs();

const onLeaveRoom = async () => {
	if (!allowedOperations.value.leaveRoom) {
		isLeaveRoomProhibitedDialogOpen.value = true;
		return;
	}

	const currentUserId = user.value?.id;
	if (!currentUserId) return;
	const roomId = room.value.id;

	const shouldLeave = await askConfirmation({
		title: t("pages.rooms.leaveRoom.confirmation", {
			roomName: room.value.name,
		}),
		confirmBtnKey: "common.actions.leave",
	});

	if (!shouldLeave) return;
	await leaveRoom(roomId);
	router.push("/rooms");
};

const onCreateBoard = async (layout: BoardLayout) => {
	const boardId = await createBoard(room.value.id, layout, t("pages.roomDetails.board.defaultName"));
	router.push(`/boards/${boardId}`);
};

const onUpdateBoardVisibility = async (board: RoomBoardItemResponse, isVisible: boolean) => {
	if (!board.allowedOperations?.updateBoardVisibility) return;
	const { success } = await updateBoardVisibility(board.id, isVisible);

	if (success) await fetchRoomAndBoards(props.room.id);
};

const onDeleteBoard = async (board: RoomBoardItemResponse) => {
	if (!board.allowedOperations?.deleteBoard) return;

	const { success } = await deleteBoard(board.id, board.title);

	if (success) await fetchRoomAndBoards(props.room.id);
};

const { executeCopyBoard } = useCopyFlow();

const onDuplicateBoard = async (board: RoomBoardItemResponse) => {
	if (!board.allowedOperations?.copyBoard) return;
	const { result } = await executeCopyBoard(board.id);
	if (result?.id) {
		await roomDetailsStore.fetchRoomAndBoards(props.room.id);
	}
};
</script>

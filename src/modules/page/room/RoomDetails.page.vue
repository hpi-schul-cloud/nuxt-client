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
					@room:edit="onEdit"
					@room:manage-members="onManageMembers"
					@room:copy="onCopy"
					@room:share="onShare"
					@room:delete="onDelete"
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
			v-if="visibleBoards.length === 0 && importTileJobs.length === 0"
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
		>
			<template #append>
				<BoardImportJobTile v-for="job in importTileJobs" :key="job.id" :job="job" min-height="132" />
			</template>
		</RoomBoardGrid>
		<SelectBoardLayoutDialog
			v-if="allowedOperations.editContent"
			v-model="boardLayoutDialogIsOpen"
			@select="onCreateBoard"
		/>
		<BoardImportDialog
			v-if="canImportBoard"
			v-model="boardImportDialogIsOpen"
			:target-type="BoardImportTargetType.ROOM"
			:target-id="room.id"
		/>
		<BoardImportFailureDialog v-if="canImportBoard" />
		<BoardImportReportDialog v-if="canImportBoard" />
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
import { useBoardImportJobsStore } from "@data-board-import";
import { useRoomAllowedOperations, useRoomBreadcrumbs, useRoomDetailsStore, useRoomStore } from "@data-room";
import {
	BoardImportDialog,
	BoardImportFailureDialog,
	BoardImportJobTile,
	BoardImportReportDialog,
	useBoardImportJobsOnPage,
	useBoardImportSources,
} from "@feature-board-import";
import { useCopyFlow } from "@feature-copy";
import { RoomBoardGrid, RoomMenu } from "@feature-room";
import { useShareFlow } from "@feature-share";
import { mdiImport, mdiPlus, mdiViewGridPlusOutline } from "@icons/material";
import { InfoAlert } from "@ui-alert";
import { EmptyState, LearningContentEmptyStateSvg } from "@ui-empty-state";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { LeaveRoomProhibitedDialog, SelectBoardLayoutDialog } from "@ui-room-details";
import { FabAction } from "@ui-speed-dial-menu";
import { useTitle } from "@vueuse/core";
import { storeToRefs } from "pinia";
import { computed, ComputedRef, ref, toRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const props = defineProps<{ room: RoomDetails }>();
const room = toRef(props, "room");

const router = useRouter();
const { t } = useI18n();

const roomDetailsStore = useRoomDetailsStore();
const { leaveRoom, deleteRoom, archiveRoom, unarchiveRoom } = useRoomStore();

const { roomBoards, room: currentRoom } = storeToRefs(roomDetailsStore);
const { createBoard, updateBoardVisibility, deleteBoard, fetchRoomAndBoards, fetchBoardsOfRoom } = roomDetailsStore;

const isLeaveRoomProhibitedDialogOpen = ref(false);

const pageTitle = computed(() => buildPageTitle(room.value.name, t("pages.roomDetails.title")));
useTitle(pageTitle);

const { allowedOperations } = useRoomAllowedOperations();

const boardLayoutDialogIsOpen = ref(false);
const boardImportDialogIsOpen = ref(false);

const { isBoardImportAvailable } = useBoardImportSources();
const canImportBoard = computed(() => isBoardImportAvailable.value && allowedOperations.value.editContent);

const { tileJobs: importTileJobs, tileBoardIds: importTileBoardIds } = storeToRefs(useBoardImportJobsStore());

useBoardImportJobsOnPage({
	targetType: BoardImportTargetType.ROOM,
	targetId: () => (canImportBoard.value ? room.value.id : undefined),
	// Only the boards: fetchRoom shows the error page for an error, but the user did not start this reload.
	onJobEnded: async () => {
		const roomId = room.value.id;
		const { boards } = await fetchBoardsOfRoom(roomId);
		if (boards && room.value.id === roomId) roomBoards.value = boards;
	},
});

// The board of an import that still runs or that failed shows as the tile of the import.
const visibleBoards = computed(() =>
	roomBoards.value?.filter(
		(board) =>
			!importTileBoardIds.value.includes(board.id) &&
			(board.isVisible ? allowedOperations.value.viewContent : allowedOperations.value.viewDraftContent)
	)
);

const roomTitle = computed(() => room.value.name);

const { getRoomsRootBreadcrumbs } = useRoomBreadcrumbs();

const breadcrumbs: ComputedRef<Breadcrumb[]> = computed(() => [
	...getRoomsRootBreadcrumbs(room.value.isArchived),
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

const onDelete = async () => {
	if (!allowedOperations.value.deleteRoom) return;

	await deleteRoom(room.value.id);
	router.push({ name: "rooms" });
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

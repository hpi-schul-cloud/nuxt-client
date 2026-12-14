<template>
	<Sortable
		ref="gridRef"
		role="application"
		:list="boards"
		class="room-content-grid mt-8"
		item-key="id"
		:options="getSortableOptions({ disabled: !allowedOperations.editContent })"
		@start="isDragging = true"
		@end="onDropEnd"
		@focusin.once="notifyOnScreenReader(t('common.instructions.orderBy.arrowKeys'))"
	>
		<template #item="{ element, index }">
			<RoomBoardGridItem
				class="draggable user-select-none room-content-grid-item"
				:class="{
					'cursor-grab room-content-grid-item-editable': allowedOperations.editContent,
					'cursor-default': !allowedOperations.editContent,
				}"
				:room-id="roomId"
				:board="element"
				:index
				@contextmenu.prevent
				@click.capture="onItemClick"
				@focusin="focusedBoard = $event.target"
				@keydown.up.down.left.right="onArrowKeyDown($event, index)"
				@update:visibility="(board, isVisible) => emit('update:boardVisibility', board, isVisible)"
				@delete:board="emit('delete:board', $event)"
				@duplicate:board="emit('duplicate:board', $event)"
			/>
		</template>
		<template #footer>
			<slot name="append" />
		</template>
	</Sortable>
</template>

<script setup lang="ts">
import RoomBoardGridItem from "./RoomBoardGridItem.vue";
import { useAriaLiveNotifier } from "@/composables/ariaLiveNotifier";
import { useSafeTask } from "@/composables/async-tasks.composable";
import { RoomBoardItem } from "@/types/room/Room";
import { RoomBoardItemResponse } from "@api-server";
import { notifyError } from "@data-app";
import { useRoomAllowedOperations, useRoomDetailsStore } from "@data-room";
import { getGridContainerColumnsCount } from "@util-browser";
import { useErrorHandler } from "@util-error-handling";
import { getSortableOptions } from "@util-sorting";
import { SortableEvent } from "sortablejs";
import { Sortable } from "sortablejs-vue3";
import { nextTick, PropType, ref, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps({
	roomId: { type: String, required: true },
	boards: { type: Array as PropType<RoomBoardItem[]>, required: true },
});

const emit = defineEmits<{
	"update:boardVisibility": [board: RoomBoardItemResponse, isVisible: boolean];
	"delete:board": [board: RoomBoardItemResponse];
	"duplicate:board": [board: RoomBoardItemResponse];
}>();

const { t } = useI18n();
const { execute, error: reorderError } = useSafeTask();

const roomDetailsStore = useRoomDetailsStore();
const { fetchRoomAndBoards, moveBoard } = roomDetailsStore;
const { generateErrorText } = useErrorHandler();
const { allowedOperations } = useRoomAllowedOperations();

const gridRef = useTemplateRef("gridRef");
const focusedBoard = ref();
const isDragging = ref(false);
const { notifyOnScreenReader } = useAriaLiveNotifier();

// Fix for firefox
const onItemClick = (evt: Event) => {
	if (isDragging.value) {
		evt.preventDefault();
	}
};

// The grid can hide boards of the room, but the server counts the position among all boards of the room.
const getRoomPosition = (gridIndex: number): number => {
	const boardAtIndex = props.boards[gridIndex];
	const position = roomDetailsStore.roomBoards.findIndex((roomBoard) => roomBoard.id === boardAtIndex?.id);

	return position === -1 ? gridIndex : position;
};

const reorderRoom = (newIndex: number, oldIndex: number) => {
	if (newIndex === oldIndex) return;

	const board = props.boards[oldIndex];
	const toPosition = getRoomPosition(newIndex);
	execute(async () => {
		if (document.startViewTransition) {
			await document.startViewTransition(async () => {
				await moveBoard(props.roomId, board.id, toPosition);
				await fetchRoomAndBoards(props.roomId);
			}).finished;
		} else {
			await moveBoard(props.roomId, board.id, toPosition);
			await fetchRoomAndBoards(props.roomId);
		}

		// The move renders the boards again, so the moved board loses its focus.
		await nextTick();
		focusedBoard.value?.focus();
		notifyOnScreenReader(t("common.actions.moved", { elementName: board.title, position: newIndex + 1 }));
	});
};

const onDropEnd = async ({ newIndex, oldIndex }: SortableEvent) => {
	isDragging.value = false;
	if (newIndex !== undefined && oldIndex !== undefined) {
		reorderRoom(newIndex, oldIndex);
	}
};

const onArrowKeyDown = (e: KeyboardEvent, oldIndex: number) => {
	if (!allowedOperations.value.editContent) return;

	let newIndex = 0;
	const cols = getGridContainerColumnsCount(gridRef.value?.containerRef);

	switch (e.key) {
		case "ArrowUp":
			newIndex = Math.max(0, oldIndex - cols);
			break;
		case "ArrowDown":
			newIndex = Math.min(props.boards.length - 1, oldIndex + cols);
			break;
		case "ArrowLeft":
			newIndex = Math.max(0, oldIndex - 1);
			break;
		case "ArrowRight":
			newIndex = Math.min(props.boards.length - 1, oldIndex + 1);
			break;
	}
	reorderRoom(newIndex, oldIndex);
};

watch(reorderError, (newError) => {
	if (newError) {
		notifyError(generateErrorText("notMoved", "board"));
	}
});
</script>
<style scoped>
.room-content-grid {
	display: grid;
	grid-gap: 16px;
	grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
}

.room-content-grid-item {
	view-transition-name: match-element;
}

::view-transition-group(*) {
	animation-duration: 250ms;
	animation-timing-function: cubic-bezier(1, 0, 0, 1);
}
</style>

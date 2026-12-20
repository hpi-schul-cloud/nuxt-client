<template>
	<div>
		<div v-if="role === Roles.TEACHER">
			<BoardImportJobTile v-for="job in importTileJobs" :key="job.id" :job="job" actions-align="start" class="mb-4" />
			<draggable
				v-model="roomData.elements"
				item-key="id"
				:animation="400"
				:delay="touchDelay"
				:sort="sortable"
				:force-fallback="true"
				ghost-class="opacity-0"
				class="elements"
				@update:model-value="onSort"
				@start="dragInProgress = true"
				@end="endDragging"
			>
				<template #item="{ element: item, index }">
					<div v-show="!isBoardOfImportTile(item)">
						<RoomBoardCard
							v-if="item.type === cardTypes.COLUMN_BOARD"
							:ref="(el) => setItemRef(el, index)"
							:board-card-index="index"
							:user-role="role"
							:key-drag="isDragging"
							:drag-in-progress="dragInProgress"
							:column-board-item="item.content"
							:course-data="{
								courseName: roomData.title,
								courseId: roomData.roomId,
							}"
							:aria-label="t('pages.room.cards.aria', boardLayoutAriaLabel(item.content.layout))"
							:has-import-report="importReportBoardIds.includes(item.content.columnBoardId)"
							:is-import-incomplete="importIncompleteBoardIds.includes(item.content.columnBoardId)"
							@move-element="moveByKeyboard"
							@on-drag="isDragging = !isDragging"
							@tab-pressed="isDragging = false"
							@copy-board="copyBoard(item.content.id)"
							@update-visibility="updateCardVisibility(item.content.id, $event)"
							@delete-board="onDeleteItem(item.content, item.type)"
							@share-board="onShareItem(item.content.columnBoardId, ShareTokenBodyParamsParentType.COLUMN_BOARD)"
							@show-import-report="boardImportJobsStore.showReportOfBoard(item.content.columnBoardId)"
						/>
						<CourseRoomTaskCard
							v-if="item.type === cardTypes.TASK"
							:ref="(el) => setItemRef(el, index)"
							:task-card-index="index"
							:user-role="role"
							:room="taskData"
							:task="asTaskResponse(item.content)"
							:aria-label="
								t('pages.room.cards.aria', {
									itemType: t('common.words.tasks'),
									itemName: getContentName(item.content),
								})
							"
							:key-drag="isDragging"
							class="task-card"
							:drag-in-progress="dragInProgress"
							@update-visibility="updateCardVisibility(item.content.id, $event)"
							@move-element="moveByKeyboard"
							@on-drag="isDragging = !isDragging"
							@tab-pressed="isDragging = false"
							@delete-task="onDeleteItem(item.content, item.type)"
							@finish-task="finishTask(item.content.id)"
							@restore-task="restoreTask(item.content.id)"
							@copy-task="copyTask(item.content.id)"
							@share-task="onShareItem(item.content.id, ShareTokenBodyParamsParentType.TASKS)"
						/>
						<RoomLessonCard
							v-if="item.type === cardTypes.LESSON"
							:ref="(el) => setItemRef(el, index)"
							:lesson-card-index="index"
							:user-role="role"
							:lesson="item.content as BoardLessonResponse"
							:room="lessonData"
							:aria-label="
								t('pages.room.cards.aria', {
									itemType: t('common.words.topic'),
									itemName: getContentName(item.content),
								})
							"
							:key-drag="isDragging"
							class="lesson-card"
							:drag-in-progress="dragInProgress"
							@update-visibility="updateCardVisibility(item.content.id, $event)"
							@move-element="moveByKeyboard"
							@on-drag="isDragging = !isDragging"
							@tab-pressed="isDragging = false"
							@open-modal="onShareItem(item.content.id, ShareTokenBodyParamsParentType.LESSONS)"
							@delete-lesson="onDeleteItem(item.content, item.type)"
							@copy-lesson="copyLesson(item.content.id)"
						/>
					</div>
				</template>
			</draggable>
		</div>
		<div v-if="role === Roles.STUDENT">
			<div v-for="(item, index) of roomData.elements" :key="index">
				<RoomBoardCard
					v-if="boardCardIsVisibleToStudent(item)"
					:ref="(el) => setItemRef(el, index)"
					:board-card-index="index"
					:user-role="role"
					:key-drag="isDragging"
					:drag-in-progress="dragInProgress"
					:column-board-item="item.content"
					:course-data="{
						courseName: roomData.title,
						courseId: roomData.roomId,
					}"
					:aria-label="
						t('pages.room.cards.aria', {
							itemType: t('pages.room.boardCard.label.columnBoard'),
							itemName: t('pages.room.boardCard.label.courseBoard'),
						})
					"
				/>
				<CourseRoomTaskCard
					v-if="item.type === cardTypes.TASK"
					:ref="(el) => setItemRef(el, index)"
					:task-card-index="index"
					:user-role="role"
					:task="asTaskResponse(item.content)"
					:aria-label="
						t('pages.room.cards.aria', {
							itemType: t('common.words.tasks'),
							itemName: getContentName(item.content),
						})
					"
					:key-drag="isDragging"
					class="task-card"
					:drag-in-progress="dragInProgress"
					@finish-task="finishTask(item.content.id)"
					@restore-task="restoreTask(item.content.id)"
				/>
				<RoomLessonCard
					v-if="item.type === cardTypes.LESSON"
					:ref="(el) => setItemRef(el, index)"
					:lesson-card-index="index"
					:user-role="role"
					:lesson="item.content as BoardLessonResponse"
					:room="lessonData"
					:aria-label="
						t('pages.room.cards.aria', {
							itemType: t('common.words.topic'),
							itemName: getContentName(item.content),
						})
					"
					:key-drag="isDragging"
					class="lesson-card"
					:drag-in-progress="dragInProgress"
				/>
			</div>
		</div>
		<EmptyState
			v-if="roomIsEmpty && importTileJobs.length === 0"
			data-testid="empty-state-item"
			:title="t('pages.room.learningContent.emptyState')"
		>
			<template #media>
				<LearningContentEmptyStateSvg />
			</template>
		</EmptyState>
	</div>
</template>

<script setup lang="ts">
import CourseRoomTaskCard from "./CourseRoomTaskCard.vue";
import { ContentItemTypeEnum } from "@/types/enum/content-item-type.enum";
import { askDeletionForItem } from "@/utils/confirmation-dialog.utils";
import {
	BoardColumnBoardResponse,
	BoardElementResponseType,
	BoardLayout,
	BoardLessonResponse,
	BoardTaskResponse,
	ImportUserResponseRoleNames,
	ShareTokenBodyParamsParentType,
	SingleColumnBoardResponse,
	TaskResponse,
} from "@api-server";
import { useBoardImportJobsStore } from "@data-board-import";
import { useCourseRoomDetailsStore } from "@data-course-rooms";
import { BoardImportJobTile } from "@feature-board-import";
import { ShareParams } from "@feature-share";
import { EmptyState, LearningContentEmptyStateSvg } from "@ui-empty-state";
import { RoomBoardCard, RoomLessonCard } from "@ui-room-details";
import { storeToRefs } from "pinia";
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import draggable from "vuedraggable";

const props = defineProps<{
	role: string;
}>();

const emit = defineEmits<{
	"copy-board-element": [payload: { id: string; type: ContentItemTypeEnum; courseId: string }];
	"share-board-element": [payload: ShareParams];
}>();

const { t } = useI18n();

const courseRoomDetailsStore = useCourseRoomDetailsStore();
const { roomIsEmpty, roomData } = storeToRefs(courseRoomDetailsStore);
const boardImportJobsStore = useBoardImportJobsStore();
const {
	tileJobs: importTileJobs,
	tileBoardIds: importTileBoardIds,
	reportBoardIds: importReportBoardIds,
	incompleteBoardIds: importIncompleteBoardIds,
} = storeToRefs(boardImportJobsStore);

// The board of an import that still runs or that failed shows as the tile of the import. The element stays in the
// list, because the sorting uses the positions in the list.
const isBoardOfImportTile = (item: SingleColumnBoardResponse["elements"][number]): boolean =>
	item.type === BoardElementResponseType.COLUMN_BOARD &&
	importTileBoardIds.value.includes((item.content as BoardColumnBoardResponse).columnBoardId);

const cardTypes = BoardElementResponseType;
const Roles = ImportUserResponseRoleNames;
const dragInProgressDelay = 100;

const isDragging = ref(false);
const dragInProgress = ref(false);
const itemRefs = ref<Record<string, { $el?: HTMLElement } | null>>({});

const setItemRef = (el: unknown, index: number) => {
	if (el) {
		itemRefs.value[`item_${index}`] = el as { $el?: HTMLElement };
	} else {
		delete itemRefs.value[`item_${index}`];
	}
};

const lessonData = computed(() => ({
	roomId: roomData.value.roomId,
	displayColor: roomData.value.displayColor,
}));
const taskData = computed(() => ({
	roomId: roomData.value.roomId,
}));
const isTouchDevice = computed(() => window.ontouchstart !== undefined);
const sortable = computed(() => props.role === Roles.TEACHER || false);
const touchDelay = computed(() => (isTouchDevice.value ? 200 : 20));

const getContentName = (content: BoardTaskResponse | BoardLessonResponse | BoardColumnBoardResponse): string =>
	"name" in content ? content.name : content.title;

const updateCardVisibility = async (elementId: string, visibility: boolean) => {
	await courseRoomDetailsStore.publishCard(elementId, visibility);
};

const onSort = async (items: Array<{ content: { id: string } }>) => {
	const idList = {
		elements: items.map((item) => item.content.id),
	};
	await courseRoomDetailsStore.sortElements(idList);
};

const moveByKeyboard = async (e: { id: string; moveIndex: number }) => {
	if (props.role === Roles.STUDENT) return;
	const elements = roomData.value.elements;
	const items = elements.map((item) => item.content.id);
	const itemIndex = items.findIndex((item: string) => item === e.id);
	let position = itemIndex + e.moveIndex;
	// A move over a hidden board would not change the visible order.
	while (elements[position] && isBoardOfImportTile(elements[position])) {
		position += e.moveIndex;
	}
	if (position < 0 || position > items.length - 1) {
		return;
	}

	[items[itemIndex], items[position]] = [items[position], items[itemIndex]];

	await courseRoomDetailsStore.sortElements({ elements: items });
	await nextTick();
	const element = itemRefs.value[`item_${position}`]?.$el;
	if (element instanceof HTMLElement) {
		element.focus();
	}
};

const boardLayoutAriaLabel = (itemLayout: BoardLayout) => {
	const columnBoardInfo = {
		itemType: t("pages.room.boardCard.label.columnBoard"),
	};
	const listBoardInfo = {
		itemType: t("pages.room.boardCard.label.listBoard"),
	};
	if (itemLayout === BoardLayout.LIST) {
		return listBoardInfo;
	} else {
		return columnBoardInfo;
	}
};

const onShareItem = (id: string, type: ShareTokenBodyParamsParentType) => {
	emit("share-board-element", { id, type });
};

const endDragging = () => {
	setTimeout(() => {
		dragInProgress.value = false;
	}, dragInProgressDelay);
};

const onDeleteItem = async (
	itemContent: { id: string; columnBoardId?: string; name?: string; title?: string },
	itemType: BoardElementResponseType
) => {
	let typeKey: string;
	switch (itemType) {
		case cardTypes.TASK:
			typeKey = "common.words.task";
			break;
		case cardTypes.LESSON:
			typeKey = "common.words.topic";
			break;
		case cardTypes.COLUMN_BOARD:
			typeKey = "common.words.board";
			break;
		default:
			return;
	}

	const confirmed = await askDeletionForItem(itemContent.name || itemContent.title || "", typeKey);

	if (!confirmed) return;

	if (itemType === cardTypes.TASK) {
		await courseRoomDetailsStore.deleteTask(itemContent.id);
	} else if (itemType === cardTypes.LESSON) {
		await courseRoomDetailsStore.deleteLesson(itemContent.id);
	} else if (itemType === cardTypes.COLUMN_BOARD) {
		await courseRoomDetailsStore.deleteBoard(itemContent.columnBoardId!);
	}
	await courseRoomDetailsStore.fetchContent(roomData.value.roomId);
};

const finishTask = async (itemId: string) => {
	await courseRoomDetailsStore.finishTask(itemId, "finish");
};

const restoreTask = async (itemId: string) => {
	await courseRoomDetailsStore.finishTask(itemId, "restore");
};

const copyTask = (taskId: string) => {
	emit("copy-board-element", {
		id: taskId,
		type: ContentItemTypeEnum.Task,
		courseId: roomData.value.roomId,
	});
};

const copyLesson = (lessonId: string) => {
	emit("copy-board-element", {
		id: lessonId,
		type: ContentItemTypeEnum.Lesson,
		courseId: roomData.value.roomId,
	});
};

const copyBoard = (columnBoardId: string) => {
	emit("copy-board-element", {
		id: columnBoardId,
		type: ContentItemTypeEnum.ColumnBoard,
		courseId: roomData.value.roomId,
	});
};

const asTaskResponse = (content: BoardTaskResponse | BoardLessonResponse | BoardColumnBoardResponse) =>
	content as unknown as TaskResponse;

const boardCardIsVisibleToStudent = (card: SingleColumnBoardResponse["elements"][number]) => {
	const isBoardCard = card.type === cardTypes.COLUMN_BOARD;
	if (!isBoardCard) return false;
	return (card.content as BoardColumnBoardResponse).published;
};

onMounted(() => {
	if (isTouchDevice.value) {
		window.addEventListener("contextmenu", (e) => e.preventDefault());
	}
});

onUnmounted(() => {
	if (isTouchDevice.value) {
		window.removeEventListener("contextmenu", (e) => e.preventDefault());
	}
});
</script>

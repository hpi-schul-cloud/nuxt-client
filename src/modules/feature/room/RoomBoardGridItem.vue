<template>
	<VCard
		class="room-content-grid-item d-flex flex-column"
		:class="isDraft ? 'bg-white' : 'bg-surface-light'"
		tabindex="0"
		:variant="isDraft ? 'outlined' : 'flat'"
		:data-testid="`board-grid-item-${index}`"
		:ripple="false"
	>
		<RouterLink tabindex="-1" :to="boardPath" class="grid-item-router-link flex-grow-1">
			<VCardSubtitle
				class="mt-4 d-flex align-center"
				:class="{ 'opacity-80': isDraft }"
				:data-testid="`board-grid-item-subtitle-${index}`"
			>
				<VIcon size="14" class="mr-1" :icon="subtitleIcon" />
				{{ subtitleText }}
			</VCardSubtitle>
			<VCardTitle
				:class="{ 'opacity-80': isDraft }"
				class="grid-item-card-title"
				:data-testid="`board-grid-title-${index}`"
			>
				<h2 class="text-break text-body-1 font-weight-bold ma-0">{{ board.title }}</h2>
			</VCardTitle>
		</RouterLink>

		<div v-if="isImportIncomplete" class="px-4">
			<WarningChip
				role="button"
				:aria-label="importIncompleteLabel"
				:data-testid="`board-grid-item-import-incomplete-${index}`"
				@click="onImportIncompleteClick"
			>
				{{ t("feature-board-import.job.incomplete") }}
			</WarningChip>
		</div>

		<KebabMenu v-if="hasAnyAllowedOperation" class="board-grid-item-menu" :data-testid="`board-dot-menu-${index}`">
			<KebabMenuActionPublish
				v-if="board.allowedOperations?.updateBoardVisibility && isDraft"
				@click="emit('update:visibility', board, true)"
			/>
			<KebabMenuActionRevert
				v-if="board.allowedOperations?.updateBoardVisibility && !isDraft"
				@click="emit('update:visibility', board, false)"
			/>
			<KebabMenuAction
				v-if="hasImportReport"
				:icon="mdiFileDocumentOutline"
				data-test-id="kebab-menu-action-import-report"
				@click="boardImportJobsStore.showReportOfBoard(board.id)"
			>
				{{ t("feature-board-import.report.show") }}
			</KebabMenuAction>
			<KebabMenuActionDuplicate v-if="board.allowedOperations?.copyBoard" @click="emit('duplicate:board', board)" />
			<KebabMenuActionDelete v-if="board.allowedOperations?.deleteBoard" @click="emit('delete:board', board)" />
		</KebabMenu>

		<VCardActions class="justify-end pr-4">
			<VBtn
				class="board-open-button"
				:data-testid="`board-open-button-${index}`"
				tabindex="0"
				variant="text"
				color="primary"
				:to="boardPath"
				:aria-label="`${subtitleText}: ${board.title}`"
			>
				{{ t("pages.room.boardCard.label.openItem") }}
			</VBtn>
		</VCardActions>
	</VCard>
</template>

<script setup lang="ts">
import { BoardLayout } from "@/types/board/Board";
import { RoomBoardItem } from "@/types/room/Room";
import { RoomBoardItemResponse } from "@api-server";
import { useBoardImportJobsStore } from "@data-board-import";
import { mdiFileDocumentOutline, mdiViewAgendaOutline, mdiViewDashboardOutline } from "@icons/material";
import { WarningChip } from "@ui-chip";
import {
	KebabMenu,
	KebabMenuAction,
	KebabMenuActionDelete,
	KebabMenuActionDuplicate,
	KebabMenuActionPublish,
	KebabMenuActionRevert,
} from "@ui-kebab-menu";
import { computed, PropType } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps({
	roomId: { type: String, required: true },
	board: { type: Object as PropType<RoomBoardItem>, required: true },
	index: { type: Number, required: true },
});

const { t } = useI18n();

const emit = defineEmits<{
	"update:visibility": [board: RoomBoardItemResponse, isVisible: boolean];
	"delete:board": [board: RoomBoardItemResponse];
	"duplicate:board": [board: RoomBoardItemResponse];
}>();

const boardImportJobsStore = useBoardImportJobsStore();
// The store has only the jobs of the current user, so only the user that imported the board has a report.
const hasImportReport = computed(() => boardImportJobsStore.reportBoardIds.includes(props.board.id));
const isImportIncomplete = computed(() => boardImportJobsStore.incompleteBoardIds.includes(props.board.id));
const importIncompleteLabel = computed(
	() => `${t("feature-board-import.job.incomplete")}: ${t("feature-board-import.report.show")}`
);

// The grid prevents the default of the click that ends a drag.
// VChip also prevents the default of Enter and Space and emits them as click.
const onImportIncompleteClick = (event: Event): void => {
	if (event instanceof KeyboardEvent || !event.defaultPrevented) {
		boardImportJobsStore.showReportOfBoard(props.board.id);
	}
};

const hasAnyAllowedOperation = computed(() => {
	const { copyBoard, deleteBoard, updateBoardVisibility } = props.board?.allowedOperations ?? {};
	return copyBoard || deleteBoard || updateBoardVisibility || hasImportReport.value;
});

const isListBoard = computed(() => props.board.layout === BoardLayout.LIST);

const isDraft = computed(() => props.board.isVisible === false);

const subtitleIcon = computed(() => (isListBoard.value ? mdiViewAgendaOutline : mdiViewDashboardOutline));

const subtitleText = computed(() => {
	const text = isListBoard.value
		? t("pages.room.boardCard.label.listBoard")
		: t("pages.room.boardCard.label.columnBoard");

	if (isDraft.value) {
		const suffix = ` - ${t("common.words.draft")}`;
		return text + suffix;
	}

	return text;
});

const boardPath = computed(() => `/boards/${props.board.id}`);
</script>

<style>
.room-content-grid-item-editable:focus-within {
	outline: auto;
}

.room-content-grid-item.cursor-default:hover:not(:has(.grid-item-router-link:hover, .board-open-button:hover))
	.v-card__overlay {
	opacity: 0;
}

.grid-item-card-title {
	max-width: 100%;
	line-height: 1.5 !important;
	white-space: normal;
}

.grid-item-router-link {
	display: block;
	text-decoration: none;
	color: inherit;
}

.grid-item-router-link:hover {
	.grid-item-card-title {
		text-decoration: underline;
	}
}

.board-grid-item-menu {
	position: absolute;
	top: 0.25rem;
	right: 0.25rem;
	z-index: var(--z-elevated);
}
</style>

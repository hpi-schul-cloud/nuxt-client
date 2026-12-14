<template>
	<VCard
		class="mx-auto mb-4 board-card"
		:class="{ 'board-hidden': isDraft }"
		hover
		:aria-label="ariaLabel"
		tabindex="0"
		role="link"
		:variant="isDraft ? 'outlined' : 'elevated'"
		:data-testid="`room-board-card-${boardCardIndex}`"
		@click="openBoard"
		@keydown.enter.self="openBoard"
		@keydown.space.prevent="$emit('on-drag')"
		@keydown.tab="$emit('tab-pressed')"
		@keydown.down.prevent="onMoveCardDown"
		@keydown.up.prevent="onMoveCardUp"
	>
		<VCardText class="pt-2">
			<div class="top-row-container mb-0">
				<div class="d-flex align-center tagline">
					<VIcon size="14" class="mr-1" :icon="titleIcon" />
					<span class="title-board-card" :data-testid="`board-card-title-${boardCardIndex}`">
						{{ cardTitle }}
					</span>
				</div>
				<div v-if="userRole === Roles.TEACHER" class="dot-menu-section">
					<RoomDotMenu
						:menu-items="actionsMenuItems"
						:data-testid="`board-card-menu-${boardCardIndex}`"
						:aria-label="$t('pages.room.boardCard.menu.ariaLabel')"
					/>
				</div>
			</div>
			<h2 class="text-h4 board-title mt-1 mb-1" :data-testid="`board-title-${boardCardIndex}`">
				{{ boardTitle }}
			</h2>
			<!-- The card opens the board on a click and has its own keys, so the events of the chip stay here. -->
			<span v-if="isImportIncomplete" @click.stop @keydown.stop>
				<WarningChip
					role="button"
					:aria-label="importIncompleteLabel"
					:data-testid="`board-card-import-incomplete-${boardCardIndex}`"
					@click="onImportIncompleteClick"
				>
					{{ t("feature-board-import.job.incomplete") }}
				</WarningChip>
			</span>
		</VCardText>
		<VCardActions v-if="isDraft && userRole === Roles.TEACHER" data-testid="board-card-actions">
			<VBtn
				v-for="(action, index) in cardActions"
				:key="index"
				:class="`action-button`"
				variant="text"
				color="primary"
				:data-testid="action.dataTestId"
				@click.stop="action.action"
			>
				{{ action.name }}
			</VBtn>
		</VCardActions>
	</VCard>
</template>

<script setup lang="ts">
import RoomDotMenu from "./RoomDotMenu.vue";
import { BoardLayout, ImportUserResponseRoleNames as Roles } from "@api-server";
import { useEnvConfig } from "@data-env";
import {
	mdiContentCopy,
	mdiFileDocumentOutline,
	mdiPencilOutline,
	mdiShareVariantOutline,
	mdiTrashCanOutline,
	mdiUndoVariant,
	mdiViewAgendaOutline,
	mdiViewDashboardOutline,
} from "@icons/material";
import { WarningChip } from "@ui-chip";
import { computed, PropType, toRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const props = defineProps({
	columnBoardItem: { type: Object, required: true },
	courseData: { type: Object, required: true },
	keyDrag: { type: Boolean, required: true },
	dragInProgress: { type: Boolean, required: true },
	ariaLabel: {
		type: String,
		default: "",
	},
	userRole: { type: String as PropType<Roles>, required: true },
	boardCardIndex: { type: Number, required: true },
	hasImportReport: { type: Boolean, default: false },
	isImportIncomplete: { type: Boolean, default: false },
});

const emit = defineEmits([
	"tab-pressed",
	"on-drag",
	"move-element",
	"copy-board",
	"share-board",
	"update-visibility",
	"delete-board",
	"show-import-report",
]);

const router = useRouter();
const { t } = useI18n();

const cardTitle = computed(() => {
	const titlePrefix = isListBoard.value
		? t("pages.room.boardCard.label.listBoard")
		: t("pages.room.boardCard.label.columnBoard");

	if (isDraft.value) {
		const titleSuffix = ` - ${t("common.words.draft")}`;
		return titlePrefix + titleSuffix;
	}

	return titlePrefix;
});

const isDraft = computed(() => !props.columnBoardItem.published);

const importIncompleteLabel = computed(
	() => `${t("feature-board-import.job.incomplete")}: ${t("feature-board-import.report.show")}`
);

const isListBoard = computed(() => props.columnBoardItem.layout === BoardLayout.LIST);

const titleIcon = computed(() => {
	const icon = isListBoard.value ? mdiViewAgendaOutline : mdiViewDashboardOutline;
	return icon;
});

const onPublish = () => {
	emit("update-visibility", true);
};

const onUnpublish = () => {
	emit("update-visibility", false);
};

const openBoard = async () => {
	if (!props.dragInProgress) {
		await router.push(`/boards/${props.columnBoardItem.columnBoardId}`);
	}
};

const onImportIncompleteClick = (): void => {
	if (!props.dragInProgress) {
		emit("show-import-report");
	}
};

const onMoveCardDown = () => {
	if (props.keyDrag) {
		emit("move-element", {
			id: props.columnBoardItem.id,
			moveIndex: 1,
		});
	}
};

const onMoveCardUp = () => {
	if (props.keyDrag) {
		emit("move-element", {
			id: props.columnBoardItem.id,
			moveIndex: -1,
		});
	}
};

const boardTitle = computed(() =>
	props.columnBoardItem.title && props.columnBoardItem.title !== ""
		? props.columnBoardItem.title
		: t("pages.room.boardCard.label.courseBoard").toString()
);

const cardActions = [
	{
		action: onPublish,
		name: t("common.action.publish"),
		dataTestId: `board-card-action-publish-${toRef(props, "boardCardIndex").value}`,
	},
];

const actionsMenuItems = computed(() => {
	const actions = [];

	actions.push({
		icon: mdiPencilOutline,
		action: openBoard,
		name: t("common.actions.edit"),
		dataTestId: `board-card-menu-action-edit-${toRef(props, "boardCardIndex").value}`,
	});
	actions.push({
		icon: mdiContentCopy,
		action: () => emit("copy-board"),
		name: t("common.actions.duplicate"),
		dataTestId: `board-card-menu-action-copy-${toRef(props, "boardCardIndex").value}`,
	});

	if (props.hasImportReport) {
		actions.push({
			icon: mdiFileDocumentOutline,
			action: () => emit("show-import-report"),
			name: t("feature-board-import.report.show"),
			dataTestId: `board-card-menu-action-import-report-${toRef(props, "boardCardIndex").value}`,
		});
	}

	if (useEnvConfig().value.FEATURE_COLUMN_BOARD_SHARE) {
		actions.push({
			icon: mdiShareVariantOutline,
			action: () => emit("share-board"),
			name: t("common.actions.shareCopy"),
			dataTestId: `board-card-menu-action-share-${toRef(props, "boardCardIndex").value}`,
		});
	}

	if (!isDraft.value) {
		actions.push({
			icon: mdiUndoVariant,
			action: onUnpublish,
			name: t("pages.room.cards.label.revert"),
			dataTestId: `board-card-menu-action-unpublish-${toRef(props, "boardCardIndex").value}`,
		});
	}

	actions.push({
		icon: mdiTrashCanOutline,
		action: () => emit("delete-board"),
		name: t("common.actions.delete"),
		dataTestId: `board-card-menu-action-remove-${toRef(props, "boardCardIndex").value}`,
	});

	return actions;
});
</script>

<style lang="scss" scoped>
.title-board-card {
	font-size: 14px;
}

.board-hidden {
	.board-title {
		opacity: 0.5;
	}

	.tagline {
		opacity: 0.65;
	}
}

.top-row-container {
	display: grid;
	grid-template-columns: 94% 6%;
	min-height: 36px;

	.tagline {
		text-align: left;

		.v-icon {
			padding-bottom: 2px;
		}
	}

	.dot-menu-section {
		text-align: right;
		height: 36px;
	}
}
</style>

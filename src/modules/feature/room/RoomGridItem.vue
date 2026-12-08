<template>
	<VCard
		class="room-grid-item d-flex flex-column"
		:class="{
			'room-grid-item--compact': compact,
			'room-grid-item--selectable': isSelectable,
			'room-grid-item--selected': isSelectable && selected,
		}"
		:data-testid="`board-grid-item-${index}`"
		:data-room-id="room.id"
		:ripple="false"
		:variant="compact ? 'flat' : 'elevated'"
		:border="compact"
	>
		<VCardItem
			class="d-block flex-grow-1"
			:class="{ 'room-grid-item__content--with-menu': isArrangeMenuVisible || isSelectable }"
			@click="onCardBodyClick"
		>
			<!-- In selection mode, card interactions stay within the selection. -->
			<component :is="selectable ? 'div' : RouterLink" v-bind="linkAttrs" class="room-link-item overflow-visible">
				<VBadge :model-value="room.isLocked" bordered :icon="mdiLock" :data-testid="`room-badge-lock-${index}`">
					<VAvatar
						rounded="lg"
						:class="avatarColor"
						class="room-grid-avatar"
						aria-hidden="true"
						:data-testid="`room-avatar-${index}`"
					>
						<span
							:class="compact ? 'text-subtitle-1 font-weight-bold' : 'text-h1'"
							class="text-white text-decoration-none"
							:data-testid="`room-short-title-${index}`"
						>
							{{ roomShortName }}
						</span>
					</VAvatar>
				</VBadge>
				<div>
					<VCardTitle class="mb-1" :data-testid="`room--title-${index}`">
						<!-- In compact cards long names are cut after two lines; the title shows them in full on hover. -->
						<component
							:is="titleTag"
							class="room-grid-item__name text-break text-body-1 font-weight-bold ma-0"
							:title="compact ? room.name : undefined"
							>{{ room.name }}</component
						>
					</VCardTitle>
					<!-- Keeps name and member count apart in the link's accessible name. -->
					<span class="d-sr-only">, </span>
					<div class="d-flex flex-wrap align-center ga-2">
						<span
							v-if="compact"
							class="d-inline-flex align-center ga-1 text-body-2 text-medium-emphasis"
							:data-testid="`room--member-count-${index}`"
						>
							<VIcon :icon="mdiAccountMultipleOutline" size="16" aria-hidden="true" />
							{{ room.totalMembers }} {{ t("common.words.member", room.totalMembers) }}
						</span>
						<VChip
							v-else
							size="small"
							:prepend-icon="mdiAccountMultipleOutline"
							class="text-decoration-none"
							:data-testid="`room--member-count-${index}`"
						>
							{{ room.totalMembers }} {{ t("common.words.member", room.totalMembers) }}
						</VChip>
						<VChip
							v-if="isExternalSchool"
							size="small"
							class="text-decoration-none"
							:data-testid="`room--external-school-${index}`"
						>
							{{ t("common.words.external") }}
						</VChip>
					</div>
				</div>
			</component>
			<div v-if="isSelectable" class="room-card-menu d-flex align-center">
				<VIcon
					v-if="selected && showDragHandle && !arrangeDisabled"
					:icon="mdiDrag"
					aria-hidden="true"
					class="cursor-grab"
				/>
				<VCheckbox
					:model-value="selected"
					:disabled="arrangeDisabled"
					:aria-label="t('pages.rooms.groups.selection.selectRoom', { name: room.name })"
					hide-details
					data-testid="room-card-select"
					@update:model-value="emit('select', $event === true)"
				/>
			</div>
			<div v-else-if="isArrangeMenuVisible" class="room-card-menu room-card-menu--on-hover">
				<KebabMenu
					data-testid="room-card-menu"
					:aria-label="t('pages.rooms.groups.roomMenu.ariaLabel', { name: room.name })"
				>
					<KebabMenuAction
						v-if="canMoveToGroup"
						:icon="mdiFolderMoveOutline"
						:disabled="arrangeDisabled"
						data-testid="room-card-menu-move-to-group"
						@click="emit('move-to-group')"
					>
						{{ t("pages.rooms.groups.roomMenu.moveToGroup") }}
					</KebabMenuAction>
					<KebabMenuAction
						:icon="mdiArrowLeft"
						:disabled="!canMoveEarlier"
						data-testid="room-card-menu-move-earlier"
						@click="emit('move-earlier')"
					>
						{{ t("pages.rooms.groups.roomMenu.moveEarlier") }}
					</KebabMenuAction>
					<KebabMenuAction
						:icon="mdiArrowRight"
						:disabled="!canMoveLater"
						data-testid="room-card-menu-move-later"
						@click="emit('move-later')"
					>
						{{ t("pages.rooms.groups.roomMenu.moveLater") }}
					</KebabMenuAction>
					<KebabMenuAction
						v-if="useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED && room.allowedOperations?.archiveRoom"
						:icon="mdiArchiveOutline"
						:disabled="arrangeDisabled"
						data-testid="room-card-menu-archive"
						@click="emit('archive-room')"
						>{{ t("pages.rooms.groups.roomMenu.archive") }}</KebabMenuAction
					>
					<KebabMenuAction
						v-if="room.allowedOperations?.deleteRoom"
						:icon="mdiTrashCanOutline"
						:disabled="arrangeDisabled"
						data-testid="room-card-menu-delete"
						@click="emit('delete-room')"
						>{{ t("pages.rooms.groups.roomMenu.delete") }}</KebabMenuAction
					>
				</KebabMenu>
			</div>
		</VCardItem>
		<VCardActions v-if="!selectable && !compact" class="justify-end pr-4">
			<VBtn
				:data-testid="`room-open-button-${index}`"
				:disabled="room.isLocked"
				variant="text"
				color="primary"
				:to="roomPath"
				:aria-label="roomAriaLabel"
			>
				{{ t("pages.room.boardCard.label.openItem") }}
			</VBtn>
		</VCardActions>
	</VCard>
</template>

<script setup lang="ts">
import { RoomItem } from "@/types/room/Room";
import { useSchoolStoreRefs } from "@data-app";
import { useEnvConfig } from "@data-env";
import {
	mdiAccountMultipleOutline,
	mdiArchiveOutline,
	mdiArrowLeft,
	mdiArrowRight,
	mdiDrag,
	mdiFolderMoveOutline,
	mdiLock,
	mdiTrashCanOutline,
} from "@icons/material";
import { KebabMenu, KebabMenuAction } from "@ui-kebab-menu";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";

const props = withDefaults(
	defineProps<{
		room: RoomItem;
		index: number;
		compact?: boolean;
		showDragHandle?: boolean;
		showArrangeMenu?: boolean;
		canMoveEarlier?: boolean;
		canMoveLater?: boolean;
		/** Arranging is temporarily not possible, e.g. while another change is being saved. */
		arrangeDisabled?: boolean;
		titleTag?: "h2" | "h3";
		/** False when there is no other section to move to, so the move dialog would be a dead end. */
		canMoveToGroup?: boolean;
		/** Selection mode: arrangeable rooms show a checkbox instead of their menu. */
		selectable?: boolean;
		selected?: boolean;
	}>(),
	{
		compact: false,
		showDragHandle: true,
		selectable: false,
		selected: false,
		showArrangeMenu: false,
		canMoveEarlier: false,
		canMoveLater: false,
		arrangeDisabled: false,
		titleTag: "h2",
		canMoveToGroup: true,
	}
);

const emit = defineEmits<{
	"move-to-group": [];
	"move-earlier": [];
	"move-later": [];
	select: [selected: boolean];
	"archive-room": [];
	"delete-room": [];
}>();

const { t } = useI18n();

const { schoolDetails } = useSchoolStoreRefs();

const isExternalSchool = computed(() => schoolDetails.value?.id !== props.room.schoolId);

const roomPath = computed(() => `/rooms/${props.room.id}`);
const roomShortName = computed(() => Array.from(props.room.name.trim()).slice(0, 2).join(""));
const avatarColor = computed(() => `room-color--${props.room.color}`);
const roomAriaLabel = computed(() => `${t("common.labels.room")} ${props.room.name}`);
const isSelectable = computed(() => props.selectable && props.room.allowedOperations?.arrangeRooms === true);
const linkAttrs = computed(() =>
	props.selectable
		? {}
		: {
				to: roomPath.value,
				tabindex: props.compact ? undefined : -1,
				"data-testid": props.compact ? `room-open-button-${props.index}` : undefined,
			}
);

// Focus goes to the checkbox, so keyboard users continue where the selection changed.
const onCardBodyClick = (event: MouseEvent) => {
	if (!isSelectable.value || props.arrangeDisabled) return;
	// The checkbox reports its own change; a click on it must not toggle the selection a second time.
	if (event.target instanceof Element && event.target.closest(".room-card-menu")) return;
	emit("select", !props.selected);
	const card = event.currentTarget instanceof HTMLElement ? event.currentTarget.closest(".room-grid-item") : null;
	card?.querySelector<HTMLInputElement>("[data-testid='room-card-select'] input")?.focus();
};

const isArrangeMenuVisible = computed(
	() => props.showArrangeMenu && props.room.allowedOperations?.arrangeRooms === true
);
</script>

<style lang="scss" scoped>
.room-grid-item--compact {
	min-inline-size: 0;
	border-radius: 8px;
}
.room-grid-item--compact .v-card-item {
	padding-block: 16px;
}
/* Every compact card has the same height: room for a two-line name above the member count, the icon at the top. The
   space is kept below the text, so a short name keeps its member count right beneath it. */
.room-grid-item--compact .room-link-item {
	--room-name-line: 1.5rem;
	align-items: flex-start;
	gap: 12px;
	min-block-size: calc(3 * var(--room-name-line) + 4px);
}
.room-grid-item--compact .room-link-item > div:last-child {
	min-inline-size: 0;
	overflow-wrap: anywhere;
}
.room-grid-item--compact .room-grid-item__name {
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	overflow: hidden;
	line-height: var(--room-name-line);
}

.room-grid-item--compact .room-grid-avatar {
	width: 48px;
	height: 48px;
}
.room-grid-item--compact .room-card-menu {
	inset-block-start: 50%;
	transform: translateY(-50%);
}
.room-grid-item:focus-within {
	outline: auto;
}

:deep(.v-card-item__content) {
	overflow: visible;
}

.room-link-item {
	display: flex;
	flex-direction: row;
	gap: 16px;
	color: inherit;
	text-decoration: none;

	.v-card-title {
		line-height: 1.5 !important;
		white-space: normal;
	}

	&:hover {
		.v-card-title {
			text-decoration: underline;
		}
	}
}

.room-grid-item--selectable .v-card-item {
	cursor: pointer;
}

.room-grid-item--selected::after {
	content: "";
	position: absolute;
	inset: 0;
	pointer-events: none;
	border: 2px solid rgb(var(--v-theme-primary));
	border-radius: inherit;
	background-color: rgba(var(--v-theme-primary), 0.06);
}

.room-grid-item__content--with-menu {
	padding-inline-end: 48px;
}

.room-card-menu {
	position: absolute;
	inset-block-start: 8px;
	inset-inline-end: 4px;
}

/* The room menu appears on hover, on keyboard focus and while it is open. Without hover (touch) it stays visible. */
@media (hover: hover) and (pointer: fine) {
	.room-card-menu--on-hover {
		opacity: 0;
		transition: opacity 0.15s ease-out;
	}

	.room-grid-item:hover .room-card-menu--on-hover,
	.room-grid-item:focus-within .room-card-menu--on-hover,
	.room-card-menu--on-hover:has([aria-expanded="true"]) {
		opacity: 1;
	}
}

.room-grid-item--selected.draggable .v-card-item {
	cursor: grab;
}

/* Several selected rooms: an opaque card on top of the stack, with the number of rooms on its corner. */
.room-grid-item.sortable-fallback[data-drag-count] {
	opacity: 1 !important;
	overflow: visible;
}

.room-grid-item.sortable-fallback[data-drag-count]::before {
	content: attr(data-drag-count);
	position: absolute;
	inset-block-start: -12px;
	inset-inline-end: -12px;
	padding: 2px 10px;
	border-radius: 999px;
	background-color: rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-on-primary));
	font-weight: 700;
	box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
	z-index: 2;
}

.room-grid-item--selected .room-grid-item__content--with-menu {
	padding-inline-end: 76px;
}

.room-grid-avatar {
	width: 5em;
	height: 5em;
	user-select: none;
	transition: 0.2s cubic-bezier(0.4, 0, 0.2, 1);
	transition-property: width, height;
}
</style>

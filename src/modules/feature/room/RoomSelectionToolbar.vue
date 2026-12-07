<template>
	<!-- The band sticks below the top bar. Its top padding lines the bar up with the page's floating "Raum erstellen"
	     button, which then sits at the end of the same row instead of covering it. -->
	<div ref="toolbarRef" class="room-selection-band" data-testid="room-selection-band">
		<VSheet
			ref="sheetRef"
			:color="isActive ? 'primary-lighten' : 'surface'"
			:rounded="isActive ? 'lg' : 0"
			:border="isActive ? false : 'b'"
			class="room-selection-toolbar"
			:style="floatingActionInset ? { paddingInlineEnd: `${floatingActionInset}px` } : undefined"
			:class="isActive ? 'room-selection-toolbar--active' : 'room-selection-toolbar--idle'"
			role="region"
			:aria-label="t('pages.rooms.groups.selection.label')"
			:aria-busy="isBusy"
			data-testid="room-selection-bar"
		>
			<!-- Present in both states, so a changed count is announced, but not the "0 selected" when selecting starts. -->
			<span class="d-sr-only" aria-live="polite" data-testid="room-selection-announcement">{{
				countAnnouncement
			}}</span>
			<div v-if="!isActive" class="room-selection-row d-flex align-center ga-4">
				<span class="me-auto text-body-2 text-medium-emphasis" data-testid="room-selection-total">
					{{ t("pages.rooms.groups.roomCount", { count: totalCount }, totalCount) }}
				</span>
				<VBtn
					variant="text"
					:prepend-icon="mdiCheckboxOutline"
					:disabled="!canStart"
					data-testid="room-selection-start"
					@click="emit('start')"
				>
					{{ t("pages.rooms.groups.selection.startShort") }}
				</VBtn>
			</div>
			<template v-else>
				<div class="room-selection-row d-flex align-center ga-2">
					<VCheckbox
						ref="selectAllRef"
						:model-value="isAllSelected"
						:indeterminate="isSomeSelected"
						:label="t('pages.rooms.groups.selection.all')"
						:disabled="disabled || selectableCount === 0"
						density="compact"
						hide-details
						class="room-selection-all flex-grow-0"
						data-testid="room-selection-all"
						@update:model-value="emit('select-all', $event === true)"
					/>
					<span
						class="room-selection-count d-flex align-center ga-2 ms-2 me-auto text-body-1 font-weight-bold text-no-wrap"
						data-testid="room-selection-count"
					>
						{{ t("pages.rooms.groups.selection.count", { count: selectedCount }, selectedCount) }}
						<VProgressCircular v-if="isBusy" size="16" width="2" indeterminate />
					</span>
					<template v-if="!isStacked">
						<div class="d-flex align-center ga-1" data-testid="room-selection-actions">
							<VBtn
								v-for="action in actions"
								:key="action.key"
								variant="text"
								:color="action.disabled ? undefined : action.color"
								:prepend-icon="action.icon"
								:disabled="action.disabled"
								:aria-describedby="action.disabled ? hintRef : undefined"
								:data-testid="action.testId"
								@click="onAction(action.key)"
							>
								{{ action.label }}
							</VBtn>
						</div>
					</template>
					<VTooltip :text="t('pages.rooms.groups.selection.end')" location="bottom">
						<template #activator="{ props: tooltipProps }">
							<!-- The label already names the button; the tooltip only shows it. -->
							<VBtn
								v-bind="{ ...tooltipProps, 'aria-describedby': undefined }"
								variant="text"
								:icon="mdiClose"
								:disabled="disabled"
								:aria-label="t('pages.rooms.groups.selection.end')"
								class="room-selection-end"
								data-testid="room-selection-end"
								@click="emit('end')"
							/>
						</template>
					</VTooltip>
				</div>
				<div v-if="isStacked" class="d-flex align-center ga-1 pb-1" data-testid="room-selection-actions">
					<VBtn
						variant="text"
						:color="isMoveDisabled ? undefined : 'primary'"
						:prepend-icon="mdiFolderMoveOutline"
						:disabled="isMoveDisabled"
						:aria-describedby="isMoveDisabled ? hintRef : undefined"
						data-testid="room-selection-move"
						@click="emit('move')"
					>
						{{ t("pages.rooms.groups.roomMenu.moveToGroup") }}
					</VBtn>
					<template v-if="!xs">
						<VBtn
							v-for="action in secondaryActions"
							:key="action.key"
							variant="text"
							:prepend-icon="action.icon"
							:disabled="action.disabled"
							:aria-describedby="action.disabled ? hintRef : undefined"
							:data-testid="action.testId"
							@click="onAction(action.key)"
						>
							{{ action.label }}
						</VBtn>
					</template>
					<KebabMenu
						v-else
						:disabled="isArchiveUnavailable && isDeleteDisabled"
						:aria-describedby="isArchiveUnavailable && isDeleteDisabled ? hintRef : undefined"
						:aria-label="t('pages.rooms.groups.selection.actions')"
						data-testid="room-selection-menu"
					>
						<KebabMenuAction
							v-for="action in secondaryActions"
							:key="action.key"
							:icon="action.icon"
							:disabled="action.disabled"
							:data-testid="action.testId"
							@click="onAction(action.key)"
						>
							{{ action.label }}
						</KebabMenuAction>
					</KebabMenu>
				</div>
				<!-- Only when something blocks an action; the checkboxes on the rooms already show how to select. -->
				<p
					v-if="hint"
					:id="hintId"
					class="room-selection-hint d-flex align-center ga-2 mb-2 text-body-2"
					data-testid="room-selection-hint"
				>
					<VIcon :icon="mdiInformationOutline" size="16" aria-hidden="true" />
					{{ hint }}
				</p>
			</template>
		</VSheet>
	</div>
</template>

<script setup lang="ts">
import { useIndeterminateCheckbox } from "./useIndeterminateCheckbox";
import {
	mdiArchiveOutline,
	mdiCheckboxOutline,
	mdiClose,
	mdiFolderMoveOutline,
	mdiInformationOutline,
	mdiTrashCanOutline,
} from "@icons/material";
import { KebabMenu, KebabMenuAction } from "@ui-kebab-menu";
import { useElementBounding, useElementSize, useEventListener } from "@vueuse/core";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";

const props = withDefaults(
	defineProps<{
		/** All rooms on the page, shown while not selecting. */
		totalCount: number;
		isActive: boolean;
		selectedCount?: number;
		/** Rooms that can be selected at all. */
		selectableCount?: number;
		canStart?: boolean;
		/** An action is running; the selection cannot be changed. */
		disabled?: boolean;
		isBusy?: boolean;
		canMove?: boolean;
		/** Most rooms that can be moved with one request. */
		moveLimit?: number;
		showArchive?: boolean;
		canArchive?: boolean;
		canDelete?: boolean;
		/** Some selected rooms may not be archived or deleted by the user. */
		showOwnerHint?: boolean;
	}>(),
	{
		selectedCount: 0,
		selectableCount: 0,
		canStart: true,
		disabled: false,
		isBusy: false,
		canMove: true,
		moveLimit: Number.POSITIVE_INFINITY,
		showArchive: false,
		canArchive: false,
		canDelete: false,
		showOwnerHint: false,
	}
);

const emit = defineEmits<{
	start: [];
	end: [];
	"select-all": [selected: boolean];
	move: [];
	archive: [];
	delete: [];
}>();

const { t } = useI18n();
const { xs } = useDisplay();

// One row where all controls fit; otherwise the actions get a row of their own.
// Measured, because the navigation drawer takes a varying part of the window.
const ROW_MIN_WIDTH = 760;
const toolbarRef = useTemplateRef("toolbarRef");
const { height: toolbarHeight } = useElementSize(toolbarRef, undefined, {
	box: "border-box",
});

// On wide screens the page's floating "Raum erstellen" button sticks at the top right. When the bar is stuck below the
// top bar as well, the bar keeps clear of the button instead of letting it cover the actions.
const FLOATING_ACTION_GAP = 16;
const floatingAction = shallowRef<HTMLElement | null>(null);
// The button may render after the bar, so it is looked up again whenever the bar moves, e.g. when the page scrolls.
const findFloatingAction = () => {
	if (floatingAction.value?.isConnected) return;
	floatingAction.value = document.querySelector<HTMLElement>(".wireframe-menu-container .v-btn");
};
onMounted(findFloatingAction);
// Overlap is measured against the bar itself, the band only adds the space above it.
const toolbarBox = useElementBounding(useTemplateRef("sheetRef"));
watch(toolbarBox.top, findFloatingAction);
const floatingActionBox = useElementBounding(floatingAction);
const floatingActionInset = computed(() => {
	if (!floatingAction.value || floatingActionBox.width.value === 0) return 0;
	const overlapsVertically =
		floatingActionBox.top.value < toolbarBox.bottom.value && floatingActionBox.bottom.value > toolbarBox.top.value;
	const overlapsHorizontally = floatingActionBox.left.value < toolbarBox.right.value;
	if (!overlapsVertically || !overlapsHorizontally) return 0;
	return Math.ceil(toolbarBox.right.value - floatingActionBox.left.value + FLOATING_ACTION_GAP);
});

const isStacked = computed(
	() => xs.value || (toolbarBox.width.value > 0 && toolbarBox.width.value - floatingActionInset.value < ROW_MIN_WIDTH)
);

const isAllSelected = computed(() => props.selectableCount > 0 && props.selectedCount >= props.selectableCount);
const isSomeSelected = computed(() => props.selectedCount > 0 && !isAllSelected.value);
useIndeterminateCheckbox(useTemplateRef("selectAllRef"), isSomeSelected);

const hasSelection = computed(() => props.selectedCount > 0);
const isMoveLimitExceeded = computed(() => props.selectedCount > props.moveLimit);
const isMoveDisabled = computed(
	() => props.disabled || !props.canMove || !hasSelection.value || isMoveLimitExceeded.value
);
const isArchiveDisabled = computed(() => props.disabled || !hasSelection.value || !props.canArchive);
const isArchiveUnavailable = computed(() => !props.showArchive || isArchiveDisabled.value);
const isDeleteDisabled = computed(() => props.disabled || !hasSelection.value || !props.canDelete);

// Only what blocks an action is explained; dragging is mentioned when selecting starts.
const hint = computed(() => {
	if (!hasSelection.value) return undefined;
	if (isMoveLimitExceeded.value) return t("pages.rooms.groups.selection.moveLimit", { max: props.moveLimit });
	if (props.showOwnerHint) return t("pages.rooms.groups.selection.ownerHint");
	return undefined;
});

type ToolbarAction = {
	key: "move" | "archive" | "delete";
	label: string;
	icon: string;
	disabled: boolean;
	testId: string;
	color?: string;
};

const secondaryActions = computed<ToolbarAction[]>(() => [
	...(props.showArchive
		? [
				{
					key: "archive" as const,
					label: t("pages.rooms.archive.menu"),
					icon: mdiArchiveOutline,
					disabled: isArchiveDisabled.value,
					testId: "room-selection-archive",
				},
			]
		: []),
	{
		key: "delete",
		label: t("common.actions.delete"),
		icon: mdiTrashCanOutline,
		disabled: isDeleteDisabled.value,
		testId: "room-selection-delete",
	},
]);

// Separate calls, so each event keeps its own type.
const onAction = (key: ToolbarAction["key"]) => {
	if (key === "move") emit("move");
	else if (key === "archive") emit("archive");
	else emit("delete");
};

// Moving is the main action, so it comes first and carries the primary color; all share one button style.
const actions = computed<ToolbarAction[]>(() => [
	{
		key: "move",
		label: t("pages.rooms.groups.roomMenu.moveToGroup"),
		icon: mdiFolderMoveOutline,
		disabled: isMoveDisabled.value,
		testId: "room-selection-move",
		color: "primary",
	},
	...secondaryActions.value,
]);

// Disabled actions point to the hint that explains them.
const hintId = `room-selection-hint-${useId()}`;
const hintRef = computed(() => (hint.value ? hintId : undefined));

// Selecting starts with its own announcement, so only later changes of the count are announced.
// Crossing the move limit is announced once, together with the count.
const countAnnouncement = ref("");
watch(
	() => props.selectedCount,
	(count, previous) => {
		if (!props.isActive) return;
		const text = t("pages.rooms.groups.selection.count", { count }, count);
		const crossedLimit = count > props.moveLimit && previous <= props.moveLimit;
		countAnnouncement.value = crossedLimit
			? `${text} ${t("pages.rooms.groups.selection.moveLimit", { max: props.moveLimit })}`
			: text;
	}
);

// Escape ends the selection, unless it closes a menu or dialog first. A tooltip does not count.
let isEndedByEscape = false;
const isOverlayOpen = () => document.querySelector(".v-overlay--active:not(.v-tooltip)") !== null;
// An Escape that started in a menu or dialog belongs to it, even if the overlay already closed when this runs.
const isFromOverlay = (event: KeyboardEvent) =>
	event.defaultPrevented || (event.target instanceof Element && event.target.closest(".v-overlay") !== null);
useEventListener(document, "keydown", async (event: KeyboardEvent) => {
	if (event.key !== "Escape" || !props.isActive || props.disabled || isFromOverlay(event) || isOverlayOpen()) return;
	isEndedByEscape = hasSelection.value;
	emit("end");
	await nextTick();
	isEndedByEscape = false;
});

// Without a visible button press, ending a selection that held rooms is confirmed for screen readers.
watch(
	() => props.isActive,
	(isActive) => {
		countAnnouncement.value = !isActive && isEndedByEscape ? t("pages.rooms.groups.selection.ended") : "";
	}
);

// The measured height keeps focused rooms clear of the sticky bars (scroll-margin in the overview, WCAG 2.4.11) and
// places notifications below the bar.
const HEIGHT_PROPERTY = "--room-selection-toolbar-height";
watch(toolbarHeight, (height) => {
	if (height > 0) document.documentElement.style.setProperty(HEIGHT_PROPERTY, `${Math.ceil(height)}px`);
});
onBeforeUnmount(() => document.documentElement.style.removeProperty(HEIGHT_PROPERTY));
</script>

<style scoped>
.room-selection-band {
	position: sticky;
	top: var(--topbar-height);
	z-index: var(--z-pinned);
	padding-top: 16px;
	background-color: rgb(var(--v-theme-surface));
}

/* Both states keep one row height, so entering the selection does not move the rooms. */
.room-selection-row {
	min-height: 56px;
}

.room-selection-toolbar--active {
	padding-inline: 12px 4px;
}

.room-selection-count {
	min-width: 0;
}

.room-selection-hint {
	padding-inline-start: 4px;
	color: rgb(var(--v-theme-on-surface));
}

/* On very short screens, e.g. with 400 % zoom, a sticky bar would cover most of the page. */
@media (max-height: 500px) {
	.room-selection-band {
		position: static;
	}
}
</style>

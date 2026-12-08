<template>
	<DefaultWireframe max-width="full" :fab-items="fabAction" main-with-bottom-padding>
		<template #header>
			<div class="d-flex align-center">
				<h1>{{ t("pages.rooms.title") }}</h1>
				<KebabMenu
					v-if="isRoomArchiveFeatureEnabled || isRoomGroupingEnabled"
					class="mx-2"
					:aria-label="t('pages.rooms.menu.ariaLabel')"
					data-testid="rooms-menu"
				>
					<KebabMenuAction
						v-if="isRoomGroupingEnabled"
						:icon="mdiPlus"
						:disabled="!isArrangementReady || isSelectingRooms"
						data-testid="rooms-menu-add-group"
						@click="groupedOverview?.openCreateDialog(roomsMenuSelector)"
					>
						{{ t("pages.rooms.groups.add") }}
					</KebabMenuAction>
					<KebabMenuAction
						v-if="isCollapseAllVisible"
						:icon="mdiArrowCollapseUp"
						data-testid="rooms-menu-collapse-all-groups"
						@click="setAllGroupsCollapsed(true)"
					>
						{{ t("pages.rooms.menu.collapseAllGroups") }}
					</KebabMenuAction>
					<KebabMenuAction
						v-if="isExpandAllVisible"
						:icon="mdiArrowExpandDown"
						data-testid="rooms-menu-expand-all-groups"
						@click="setAllGroupsCollapsed(false)"
					>
						{{ t("pages.rooms.menu.expandAllGroups") }}
					</KebabMenuAction>
					<KebabMenuAction
						v-if="isRoomArchiveFeatureEnabled"
						:icon="mdiArchiveOutline"
						data-testid="rooms-menu-archived-rooms"
						@click="router.push({ name: 'rooms-archive' })"
					>
						{{ t("pages.rooms.archived.title") }}
					</KebabMenuAction>
				</KebabMenu>
			</div>
		</template>
		<RoomsWelcomeInfo class="mt-8" />
		<template v-if="isRoomGroupingEnabled">
			<VContainer v-if="isArrangementInitialLoading" class="loader">
				<VSkeletonLoader ref="skeleton-loader" type="date-picker-days" class="mt-6" />
			</VContainer>
			<template v-else>
				<EmptyState v-if="isArrangementEmpty" :title="t('pages.rooms.emptyState')">
					<template #media>
						<RoomsEmptyStateSvg />
					</template>
				</EmptyState>
				<RoomGroupedOverview ref="groupedOverview" @selection-change="isSelectingRooms = $event" />
			</template>
		</template>
		<template v-else>
			<VContainer v-if="isLoading && isEmpty" class="loader">
				<VSkeletonLoader ref="skeleton-loader" type="date-picker-days" class="mt-6" />
			</VContainer>
			<EmptyState v-else-if="isEmpty" :title="t('pages.rooms.emptyState')">
				<template #media>
					<RoomsEmptyStateSvg />
				</template>
			</EmptyState>
			<RoomGrid v-else :rooms />
		</template>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { useAriaLiveNotifier } from "@/composables/ariaLiveNotifier";
import { buildPageTitle } from "@/utils/pageTitle";
import { Permission } from "@api-server";
import { useAppStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { useRoomArrangementStore, useRoomStore } from "@data-room";
import { useImportFlow } from "@feature-import";
import { RoomGrid, RoomGroupedOverview, RoomsWelcomeInfo } from "@feature-room";
import { mdiArchiveOutline, mdiArrowCollapseUp, mdiArrowExpandDown, mdiPlus } from "@icons/material";
import { EmptyState, RoomsEmptyStateSvg } from "@ui-empty-state";
import { KebabMenu, KebabMenuAction } from "@ui-kebab-menu";
import { DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { sortBy } from "lodash-es";
import { storeToRefs } from "pinia";
import { computed, nextTick, onMounted, ref, toValue, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { rooms, isLoading, isEmpty } = storeToRefs(useRoomStore());

const { fetchRooms } = useRoomStore();

const arrangementStore = useRoomArrangementStore();
const groupedOverview = useTemplateRef("groupedOverview");
const {
	isInitialLoading: isArrangementInitialLoading,
	isEmpty: isArrangementEmpty,
	isReady: isArrangementReady,
	groups: arrangementGroups,
	view: arrangementView,
	ungroupedCollapsed,
} = storeToRefs(arrangementStore);
const { notifyOnScreenReader } = useAriaLiveNotifier();

const pageTitle = computed(() => buildPageTitle(t("pages.rooms.title")));
useTitle(pageTitle);

const isRoomArchiveFeatureEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED);
const isRoomGroupingEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_GROUPING_ENABLED);

// Collapsed states of all shown sections; "Ungrouped" is only shown while it has rooms.
const sectionCollapsedStates = computed(() => {
	if (!isRoomGroupingEnabled.value || !isArrangementReady.value) return [];
	const states = arrangementGroups.value.map((group) => group.collapsed);
	if ((arrangementView.value?.ungrouped.length ?? 0) > 0) states.push(ungroupedCollapsed.value);
	return states;
});
// Without named groups, "Ungrouped" only gets a heading to expand it again once it is collapsed.
const isCollapseAllVisible = computed(
	() => arrangementGroups.value.length > 0 && sectionCollapsedStates.value.some((collapsed) => !collapsed)
);
const isExpandAllVisible = computed(() => sectionCollapsedStates.value.some((collapsed) => collapsed));

const setAllGroupsCollapsed = async (collapsed: boolean) => {
	const isApplied = await arrangementStore.setAllGroupsCollapsed(collapsed);
	if (isApplied) {
		notifyOnScreenReader(
			t(collapsed ? "pages.rooms.groups.announce.allCollapsed" : "pages.rooms.groups.announce.allExpanded")
		);
	}
};

const loadRooms = () => (isRoomGroupingEnabled.value ? arrangementStore.loadOverview() : fetchRooms());

const isSelectingRooms = ref(false);
// The create dialog returns focus to the page menu trigger when it was opened from there.
const roomsMenuSelector = "[data-testid='rooms-menu']";

const canCreateRoom = computed(() => toValue(useAppStore().hasPermission(Permission.SCHOOL_CREATE_ROOM)));

const fabAction = computed(() => {
	if (!canCreateRoom.value) return;

	return [
		{
			icon: mdiPlus,
			label: t("pages.rooms.fab.title"),
			to: "/rooms/new",
			dataTestId: "fab-add-room",
		},
	];
});

const availableDestinations = computed(() =>
	sortBy(
		rooms.value.filter((room) => !room.isLocked && (room.allowedOperations?.editContent ?? false)),
		(r) => r.name
	)
);

const { executeImport } = useImportFlow();

const executeImportFlow = async (token: string) => {
	// rooms might not be loaded yet, so we need to fetch them before executing the import
	await fetchRooms();
	const { destinations: importDestinations, success } = await executeImport(token, availableDestinations);

	if (!success) {
		router.push({ name: "rooms" });
		return;
	}

	const destinations = importDestinations ?? [];

	if (destinations.length === 1 && destinations[0].type === "room") {
		router.replace({ name: "room-details", params: { id: destinations[0].id } });
	} else if (destinations.length === 1 && destinations[0].type === "column" && "boardId" in destinations[0]) {
		router.replace({ name: "boards-id", params: { id: destinations[0].boardId } });
	} else if (destinations.length === 1 && destinations[0].type === "board") {
		router.replace({ name: "boards-id", params: { id: destinations[0].id } });
	} else {
		router.replace({ name: "rooms" });
		loadRooms();
	}
};

watch(
	() => route.query.import,
	(newValue) => {
		if (newValue) {
			const token = newValue as string;
			executeImportFlow(token);
		}
	},
	{ immediate: true }
);

onMounted(async () => {
	await loadRooms();
	if (route.hash?.startsWith("#room-group-")) {
		await nextTick();
		document.getElementById(route.hash.slice(1))?.scrollIntoView({ block: "start" });
	}
});
</script>

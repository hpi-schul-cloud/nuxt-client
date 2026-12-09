<template>
	<DefaultWireframe max-width="short" :breadcrumbs="breadcrumbs">
		<template #header>
			<h1 data-testid="page-title">
				{{ $t("pages.rooms.fab.title") }}
			</h1>
		</template>
		<!-- a new suggestion starts a new form, so leaving it afterwards does not count the name as a change -->
		<RoomForm :key="suggestedName" :room="roomData" @save="onSave" @cancel="onCancel" />
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { ApiResponseError } from "@/types/common/commons";
import { RoomColor, RoomCreateParams } from "@/types/room/Room";
import { buildPageTitle } from "@/utils/pageTitle";
import { notifyError } from "@data-app";
import { useRoomStore } from "@data-room";
import { RoomForm } from "@feature-room";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

const { t } = useI18n();

const router = useRouter();
const route = useRoute();

// the quick navigation offers to create a room under the name that was searched for
const suggestedName = computed(() => (typeof route.query.name === "string" ? route.query.name.trim() : ""));

const newRoomData = (): RoomCreateParams => ({
	name: suggestedName.value,
	color: RoomColor.BLUE_GREY,
	features: [],
});

const roomData = ref<RoomCreateParams>(newRoomData());

// the page stays mounted when only the query changes, e.g. when the palette is used on this very page
watch(suggestedName, () => {
	roomData.value = newRoomData();
});

const { createRoom } = useRoomStore();

const pageTitle = computed(() => buildPageTitle(`${t("pages.roomCreate.title")}`));
useTitle(pageTitle);

const breadcrumbs: Breadcrumb[] = [
	{
		title: t("pages.rooms.title"),
		to: "/rooms",
	},
	{
		title: t("pages.rooms.fab.title"),
		disabled: true,
	},
];

const onSave = async (payload: { room: RoomCreateParams }) => {
	const { result: room, error } = await createRoom(payload.room);

	if (error && isInvalidRequestError(error)) {
		notifyError(t("components.roomForm.validation.generalSaveError"));
	} else if (room) {
		router.push({ name: "room-details", params: { id: room.data.id } });
	}
};

const isInvalidRequestError = (error: unknown): boolean => {
	const apiError = error as ApiResponseError;
	return apiError.code === 400;
};

const onCancel = () => {
	router.push({
		name: "rooms",
	});
};
</script>

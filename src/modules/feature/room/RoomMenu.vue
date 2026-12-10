<template>
	<KebabMenu class="mx-2" :aria-label="t('pages.roomDetails.ariaLabels.menu')" data-testid="room-menu">
		<KebabMenuActionEdit v-if="allowedOperations.updateRoom" @click="() => $emit('room:edit')" />
		<KebabMenuAction
			v-if="isRoomGroupingEnabled && !isArchived && allowedOperations.arrangeRooms"
			:icon="mdiFolderMoveOutline"
			data-testid="kebab-menu-action-move"
			@click="() => $emit('room:move')"
		>
			{{ t("pages.rooms.groups.roomMenu.moveToGroup") }}
		</KebabMenuAction>
		<KebabMenuActionRoomMembers
			v-if="allowedOperations.viewMemberlist"
			:members-info-text="membersInfoText"
			@click="() => $emit('room:manage-members')"
		/>
		<KebabMenuActionRoomCopy
			v-if="isRoomCopyFeatureEnabled && allowedOperations.copyRoom"
			@click="() => $emit('room:copy')"
		/>
		<KebabMenuActionShare
			v-if="isRoomShareFeatureEnabled && allowedOperations.shareRoom"
			@click="() => $emit('room:share')"
		/>
		<KebabMenuAction
			v-if="isRoomArchiveFeatureEnabled && !isArchived && allowedOperations.archiveRoom"
			:icon="mdiArchiveOutline"
			data-testid="kebab-menu-action-archive"
			@click="() => $emit('room:archive')"
		>
			{{ t("pages.rooms.archive.menu") }}
		</KebabMenuAction>
		<KebabMenuAction
			v-if="isRoomArchiveFeatureEnabled && isArchived && allowedOperations.archiveRoom"
			:icon="mdiRestore"
			data-testid="kebab-menu-action-unarchive"
			@click="() => $emit('room:unarchive')"
		>
			{{ t("common.actions.restore") }}
		</KebabMenuAction>
		<KebabMenuActionDelete v-if="allowedOperations.deleteRoom" :name="roomName" @click="onDeleteRoom" />
		<KebabMenuActionLeaveRoom @click="() => $emit('room:leave')" />
	</KebabMenu>
</template>

<script setup lang="ts">
import { askDeletionForItem } from "@/utils/confirmation-dialog.utils";
import { useEnvConfig } from "@data-env";
import { useRoomAllowedOperations } from "@data-room";
import { mdiArchiveOutline, mdiFolderMoveOutline, mdiRestore } from "@icons/material";
import {
	KebabMenu,
	KebabMenuAction,
	KebabMenuActionDelete,
	KebabMenuActionEdit,
	KebabMenuActionLeaveRoom,
	KebabMenuActionRoomCopy,
	KebabMenuActionRoomMembers,
	KebabMenuActionShare,
} from "@ui-kebab-menu";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps({
	roomName: { type: String, required: true },
	isArchived: { type: Boolean, default: false },
});

const emit = defineEmits([
	"room:move",
	"room:edit",
	"room:manage-members",
	"room:delete",
	"room:copy",
	"room:share",
	"room:leave",
	"room:archive",
	"room:unarchive",
]);

const { t } = useI18n();

const isRoomCopyFeatureEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_COPY_ENABLED);
const isRoomShareFeatureEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_SHARE);
const isRoomArchiveFeatureEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED);
const isRoomGroupingEnabled = computed(() => useEnvConfig().value.FEATURE_ROOM_GROUPING_ENABLED);

const { allowedOperations } = useRoomAllowedOperations();

const membersInfoText = computed(() =>
	allowedOperations.value.addMembers ? t("pages.rooms.members.manage") : t("pages.rooms.members.view")
);

// With room grouping the page asks with its own dialog, as the deletion can then still be undone from its notification.
const onDeleteRoom = async () => {
	if (!isRoomGroupingEnabled.value) {
		const shouldDelete = await askDeletionForItem(props.roomName, "common.labels.room");
		if (!shouldDelete) return;
	}
	emit("room:delete");
};
</script>

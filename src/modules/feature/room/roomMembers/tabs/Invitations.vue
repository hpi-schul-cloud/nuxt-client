<template>
	<p data-testid="info-text">
		{{ t("pages.rooms.members.tab.invitations.infoText") }}
		<HelpContext id="room.invitation-link" :label="t('pages.rooms.members.tab.invitations')" />
	</p>
	<div class="mb-12">
		<InvitationTable :header-bottom="headerBottom" :show-select="true" />
	</div>
</template>
<script setup lang="ts">
import InvitationTable from "../tables/InvitationTable.vue";
import { useRoomInvitationLinkStore } from "@data-room";
import { HelpContext } from "@feature-help";
import { onMounted } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const roomInvitationLinkStore = useRoomInvitationLinkStore();

defineProps({
	headerBottom: {
		type: Number,
		default: 0,
	},
});

onMounted(async () => {
	await roomInvitationLinkStore.fetchLinks();
});
</script>

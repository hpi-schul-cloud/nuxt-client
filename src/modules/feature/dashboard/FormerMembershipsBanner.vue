<template>
	<VCard
		v-if="(hasFormerMemberships || hasIncompleteTransfers) && !isDismissed"
		variant="tonal"
		color="primary"
		class="former-memberships-banner mb-6 pa-4 rounded-lg"
		data-testid="former-memberships-banner"
	>
		<div class="d-flex align-start justify-space-between flex-wrap ga-3">
			<div class="d-flex align-start ga-3 flex-grow-1">
				<VIcon :icon="mdiSchoolOutline" size="32" class="mt-1" color="primary" aria-hidden="true" />
				<div>
					<h2 class="text-h6 font-weight-bold mb-1" data-testid="former-memberships-banner-title">
						{{ t("formerMemberships.banner.title") }}
					</h2>
					<p v-if="hasFormerMemberships" class="text-body-2 mb-0" data-testid="former-memberships-banner-description">
						{{ t("formerMemberships.banner.description", { courseCount, roomCount }) }}
					</p>
				</div>
			</div>

			<div class="d-flex align-center ga-2">
				<VBtn
					v-if="hasFormerMemberships"
					color="primary"
					variant="elevated"
					:prepend-icon="mdiCheck"
					:loading="isTransferAllRunning"
					:disabled="isProcessing"
					data-testid="transfer-all-btn"
					@click="onTransferAll"
				>
					{{ t("formerMemberships.actions.transferAll") }}
				</VBtn>

				<VBtn
					v-if="hasFormerMemberships"
					variant="outlined"
					color="primary"
					:append-icon="showDetails ? mdiChevronUp : mdiChevronDown"
					:aria-expanded="showDetails"
					data-testid="toggle-details-btn"
					@click="showDetails = !showDetails"
				>
					{{ showDetails ? t("formerMemberships.banner.hideDetails") : t("formerMemberships.banner.showDetails") }}
				</VBtn>

				<VBtn
					variant="text"
					:icon="mdiClose"
					size="small"
					data-testid="dismiss-banner-btn"
					:aria-label="t('common.labels.close')"
					@click="dismissBanner"
				/>
			</div>
		</div>

		<VAlert
			v-for="transfer in incompleteTransfers"
			:key="`${transfer.type}-${transfer.refId}`"
			type="warning"
			variant="tonal"
			class="mt-4"
			closable
			:close-label="t('common.labels.close')"
			data-testid="former-membership-incomplete-transfer"
			@click:close="dismissIncompleteTransfer(transfer.type, transfer.refId)"
		>
			<p class="mb-1">{{ t("formerMemberships.incomplete.title", { name: transfer.name }) }}</p>
			<ul class="pl-4 mb-1" data-testid="former-membership-failed-files">
				<li v-for="fileName in transfer.failedFiles" :key="fileName">{{ fileName }}</li>
			</ul>
			<p class="mb-0">{{ t("formerMemberships.incomplete.hint") }}</p>
		</VAlert>

		<VExpandTransition>
			<div v-if="showDetails && hasFormerMemberships" class="mt-4 pt-4 border-t">
				<FormerMembershipsList />
			</div>
		</VExpandTransition>
	</VCard>
</template>

<script setup lang="ts">
import FormerMembershipsList from "./FormerMembershipsList.vue";
import { askConfirmation } from "@/utils/confirmation-dialog.utils";
import { useFormerMembershipStore, useFormerMembershipStoreRefs } from "@data-app";
import { mdiCheck, mdiChevronDown, mdiChevronUp, mdiClose, mdiSchoolOutline } from "@icons/material";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { fetchFormerMemberships, transferAllMemberships, dismissBanner, dismissIncompleteTransfer } =
	useFormerMembershipStore();
const {
	hasFormerMemberships,
	hasIncompleteTransfers,
	incompleteTransfers,
	isDismissed,
	isProcessing,
	isTransferAllRunning,
	courseCount,
	roomCount,
} = useFormerMembershipStoreRefs();

const showDetails = ref(false);

const onTransferAll = async () => {
	const shouldTransfer = await askConfirmation({
		title: t("formerMemberships.confirmation.transferAll.title"),
		message: t("formerMemberships.confirmation.transferAll.message"),
		confirmBtnKey: "formerMemberships.actions.transferAll",
	});

	if (!shouldTransfer) return;
	await transferAllMemberships();
};

onMounted(async () => {
	await fetchFormerMemberships();
});
</script>

<style scoped lang="scss">
.former-memberships-banner {
	border: 1px solid rgba(var(--v-theme-primary), 0.3) !important;
}
.border-t {
	border-top: 1px solid rgba(var(--v-theme-primary), 0.2);
}
</style>

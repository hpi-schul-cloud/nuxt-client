<template>
	<ul class="former-memberships-list pa-0" data-testid="former-memberships-list">
		<li
			v-for="item in items"
			:key="`${item.type}-${item.refId}`"
			class="former-membership-item d-flex align-center justify-space-between flex-wrap pa-3 mb-2 rounded bg-surface"
			data-testid="former-membership-item"
		>
			<div class="d-flex align-center ga-3 mr-4 my-1">
				<VIcon
					:icon="item.type === FormerMembershipType.COURSE ? mdiSchoolOutline : mdiAccountGroupOutline"
					aria-hidden="true"
					size="28"
					color="primary"
					data-testid="former-membership-icon"
				/>
				<div>
					<div class="d-flex align-center ga-2">
						<span class="font-weight-bold text-subtitle-1" data-testid="former-membership-name">
							{{ item.name }}
						</span>
						<VChip size="x-small" variant="tonal" color="primary">
							{{ t(`formerMemberships.types.${item.type}`) }}
						</VChip>
					</div>
					<div class="text-caption text-medium-emphasis" data-testid="former-membership-school">
						{{ item.schoolName || item.schoolId }}
					</div>
					<div
						v-if="isItemSlow(item.type, item.refId)"
						class="d-flex align-center ga-1 text-caption mt-1"
						role="status"
						data-testid="former-membership-slow-hint"
					>
						<VIcon :icon="mdiClockOutline" size="16" aria-hidden="true" />
						{{ t("formerMemberships.list.slowTransferHint") }}
					</div>
				</div>
			</div>

			<div class="d-flex align-center ga-2 my-1">
				<VBtn
					size="small"
					color="primary"
					variant="elevated"
					:prepend-icon="mdiCheck"
					:loading="isItemProcessing(item.type, item.refId)"
					:disabled="isTransferAllRunning || isItemProcessing(item.type, item.refId)"
					:aria-label="t('formerMemberships.actions.transferItem', { name: item.name })"
					data-testid="former-membership-transfer-btn"
					@click="transferMembership(item.type, item.refId, item.name)"
				>
					{{ t("formerMemberships.actions.transfer") }}
				</VBtn>

				<VBtn
					size="small"
					color="error"
					variant="text"
					:prepend-icon="mdiDeleteOutline"
					:disabled="isTransferAllRunning || isItemProcessing(item.type, item.refId)"
					:aria-label="t('formerMemberships.actions.discardItem', { name: item.name })"
					data-testid="former-membership-discard-btn"
					@click="onDiscard(item)"
				>
					{{ t("formerMemberships.actions.discard") }}
				</VBtn>
			</div>
		</li>
	</ul>
</template>

<script setup lang="ts">
import { askConfirmation } from "@/utils/confirmation-dialog.utils";
import { FormerMembershipType } from "@api-server";
import { FormerMembershipItem, useFormerMembershipStore, useFormerMembershipStoreRefs } from "@data-app";
import { mdiAccountGroupOutline, mdiCheck, mdiClockOutline, mdiDeleteOutline, mdiSchoolOutline } from "@icons/material";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { transferMembership, discardMembership, isItemProcessing, isItemSlow } = useFormerMembershipStore();
const { items, isTransferAllRunning } = useFormerMembershipStoreRefs();

const onDiscard = async (item: FormerMembershipItem) => {
	const shouldDiscard = await askConfirmation({
		title: t("formerMemberships.confirmation.discard.title", { name: item.name }),
		message: t("formerMemberships.confirmation.discard.message"),
		confirmBtnKey: "formerMemberships.actions.discard",
	});

	if (!shouldDiscard) return;
	await discardMembership(item.type, item.refId, item.name);
};
</script>

<style scoped lang="scss">
.former-memberships-list {
	list-style: none;
}
.former-membership-item {
	border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>

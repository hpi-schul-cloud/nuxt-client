import { notifyError, notifySuccess } from "./notification-store";
import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { $axios } from "@/utils/api";
import { FormerMembershipApiFactory, FormerMembershipListItemResponse, FormerMembershipType } from "@api-server";
import { defineStore, storeToRefs } from "pinia";
import { computed, ref } from "vue";

export type FormerMembershipItem = FormerMembershipListItemResponse;

export interface IncompleteTransfer {
	type: FormerMembershipType;
	refId: string;
	name: string;
	failedFiles: string[];
}

/** After this time a running transfer is shown as taking longer, e.g. because a file copy is tried again. */
export const SLOW_TRANSFER_HINT_MS = 5000;

const getItemKey = (type: FormerMembershipType, refId: string) => `${type}-${refId}`;

export const useFormerMembershipStore = defineStore("formerMembershipStore", () => {
	const { t } = useI18nGlobal();
	const formerMembershipApi = FormerMembershipApiFactory(undefined, "/v3", $axios);
	const items = ref<FormerMembershipItem[]>([]);
	const isDismissed = ref(false);
	const processingKeys = ref<Set<string>>(new Set());
	const slowKeys = ref<Set<string>>(new Set());
	const incompleteTransfers = ref<IncompleteTransfer[]>([]);

	const { execute: executeFetch, isRunning: isLoading } = useSafeAxiosTask();
	// the actions of the items can run at the same time, their state is tracked per item in processingKeys
	const { execute: executeItemAction } = useSafeAxiosTask();
	const { execute: executeTransferAll, isRunning: isTransferAllRunning } = useSafeAxiosTask();

	const isProcessing = computed(() => isTransferAllRunning.value || processingKeys.value.size > 0);
	const hasFormerMemberships = computed(() => items.value.length > 0);
	const hasIncompleteTransfers = computed(() => incompleteTransfers.value.length > 0);
	const courseCount = computed(() => items.value.filter((i) => i.type === FormerMembershipType.COURSE).length);
	const roomCount = computed(() => items.value.filter((i) => i.type === FormerMembershipType.ROOM).length);

	const isItemProcessing = (type: FormerMembershipType, refId: string) =>
		processingKeys.value.has(getItemKey(type, refId));

	const isItemSlow = (type: FormerMembershipType, refId: string) => slowKeys.value.has(getItemKey(type, refId));

	const addIncompleteTransfer = (type: FormerMembershipType, refId: string, name: string, failedFiles: string[]) => {
		incompleteTransfers.value = [...incompleteTransfers.value, { type, refId, name, failedFiles }];
	};

	const dismissIncompleteTransfer = (type: FormerMembershipType, refId: string) => {
		incompleteTransfers.value = incompleteTransfers.value.filter(
			(transfer) => !(transfer.type === type && transfer.refId === refId)
		);
	};

	const removeItem = (type: FormerMembershipType, refId: string) => {
		items.value = items.value.filter((item) => !(item.type === type && item.refId === refId));
	};

	const fetchFormerMemberships = async () => {
		const { result } = await executeFetch(
			() => formerMembershipApi.formerMembershipControllerList(),
			t("formerMemberships.notifications.fetchError")
		);
		if (result?.data) {
			items.value = result.data;
		}
		return result?.data ?? [];
	};

	const transferMembership = async (type: FormerMembershipType, refId: string, name: string) => {
		const key = getItemKey(type, refId);
		processingKeys.value.add(key);
		const slowTimer = setTimeout(() => slowKeys.value.add(key), SLOW_TRANSFER_HINT_MS);
		try {
			const { result } = await executeItemAction(
				() => formerMembershipApi.formerMembershipControllerTransfer(type, refId),
				t("formerMemberships.notifications.transferError", { name })
			);
			if (result?.data?.success) {
				removeItem(type, refId);
				const failedFiles = result.data.failedFiles ?? [];
				if (failedFiles.length > 0) {
					addIncompleteTransfer(type, refId, name, failedFiles);
				} else {
					notifySuccess(t("formerMemberships.notifications.transferSuccess", { name }));
				}
				return true;
			}
			return false;
		} finally {
			clearTimeout(slowTimer);
			slowKeys.value.delete(key);
			processingKeys.value.delete(key);
		}
	};

	const transferAllMemberships = async () => {
		const { result } = await executeTransferAll(
			() => formerMembershipApi.formerMembershipControllerTransferAll(),
			t("formerMemberships.notifications.transferAllError")
		);
		if (result?.data) {
			const res = result.data;
			const successfulResults = res.results.filter((r) => r.success);
			const incompleteResults = successfulResults.filter((r) => (r.failedFiles ?? []).length > 0);
			incompleteResults.forEach((r) => {
				const name = items.value.find((item) => item.type === r.type && item.refId === r.refId)?.name ?? "";
				addIncompleteTransfer(r.type, r.refId, name, r.failedFiles ?? []);
			});
			const successfulKeys = new Set(successfulResults.map((r) => getItemKey(r.type, r.refId)));
			items.value = items.value.filter((item) => !successfulKeys.has(getItemKey(item.type, item.refId)));
			if (res.failed > 0) {
				notifyError(
					t("formerMemberships.notifications.transferAllPartialError", {
						count: res.failed,
						transferred: res.transferred,
					})
				);
			} else if (res.transferred > 0 && incompleteResults.length === 0) {
				notifySuccess(t("formerMemberships.notifications.transferAllSuccess"));
			}
			return res;
		}
		return undefined;
	};

	const discardMembership = async (type: FormerMembershipType, refId: string, name: string) => {
		const key = getItemKey(type, refId);
		processingKeys.value.add(key);
		try {
			const { success } = await executeItemAction(
				() => formerMembershipApi.formerMembershipControllerDiscard(type, refId),
				t("formerMemberships.notifications.discardError", { name })
			);
			if (success) {
				removeItem(type, refId);
				notifySuccess(t("formerMemberships.notifications.discardSuccess", { name }));
				return true;
			}
			return false;
		} finally {
			processingKeys.value.delete(key);
		}
	};

	const dismissBanner = () => {
		isDismissed.value = true;
	};

	return {
		items,
		isLoading,
		isProcessing,
		isTransferAllRunning,
		isDismissed,
		isItemProcessing,
		isItemSlow,
		incompleteTransfers,
		hasIncompleteTransfers,
		dismissIncompleteTransfer,
		hasFormerMemberships,
		courseCount,
		roomCount,
		fetchFormerMemberships,
		transferMembership,
		transferAllMemberships,
		discardMembership,
		dismissBanner,
	};
});

export const useFormerMembershipStoreRefs = () => storeToRefs(useFormerMembershipStore());

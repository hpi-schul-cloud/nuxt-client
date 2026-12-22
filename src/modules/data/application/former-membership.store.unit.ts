import { SLOW_TRANSFER_HINT_MS, useFormerMembershipStore } from "./former-membership.store";
import { useNotificationStore } from "./notification-store";
import { initializeAxios } from "@/utils/api";
import { mockApi, mockApiResponse, mockAxiosInstance } from "@@/tests/test-utils";
import * as serverApi from "@api-server";
import { FormerMembershipListItemResponse, FormerMembershipType } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
import { setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, Mocked, vi } from "vitest";

describe("useFormerMembershipStore", () => {
	let api: Mocked<serverApi.FormerMembershipApiInterface>;

	const courseItem: FormerMembershipListItemResponse = {
		type: FormerMembershipType.COURSE,
		refId: "c-1",
		name: "Mathematik 10",
		schoolId: "s-1",
		schoolName: "Schule A",
	};
	const roomItem: FormerMembershipListItemResponse = {
		type: FormerMembershipType.ROOM,
		refId: "r-1",
		name: "Projektraum",
		schoolId: "s-1",
		schoolName: "Schule A",
	};

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		vi.clearAllMocks();
		vi.spyOn(logger, "error").mockImplementation(vi.fn());

		api = mockApi<serverApi.FormerMembershipApiInterface>();
		vi.spyOn(serverApi, "FormerMembershipApiFactory").mockReturnValue(api);
		initializeAxios(mockAxiosInstance());
	});

	const setup = (items: FormerMembershipListItemResponse[] = [courseItem, roomItem]) => {
		const store = useFormerMembershipStore();
		store.items = [...items];

		return { store };
	};

	it("initializes with default empty state", () => {
		const { store } = setup([]);

		expect(store.items).toEqual([]);
		expect(store.hasFormerMemberships).toBe(false);
		expect(store.courseCount).toBe(0);
		expect(store.roomCount).toBe(0);
		expect(store.isDismissed).toBe(false);
	});

	describe("fetchFormerMemberships", () => {
		it("fetches former memberships and updates counts", async () => {
			const { store } = setup([]);
			api.formerMembershipControllerList.mockResolvedValueOnce(mockApiResponse({ data: [courseItem, roomItem] }));

			const result = await store.fetchFormerMemberships();

			expect(result).toEqual([courseItem, roomItem]);
			expect(store.items).toEqual([courseItem, roomItem]);
			expect(store.hasFormerMemberships).toBe(true);
			expect(store.courseCount).toBe(1);
			expect(store.roomCount).toBe(1);
		});

		it("keeps the list empty and notifies an error when the request fails", async () => {
			const { store } = setup([]);
			api.formerMembershipControllerList.mockRejectedValueOnce(new Error("failed"));

			const result = await store.fetchFormerMemberships();

			expect(result).toEqual([]);
			expect(store.items).toEqual([]);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
		});
	});

	describe("transferMembership", () => {
		it("transfers a membership, removes it from items, and notifies success", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransfer.mockResolvedValueOnce(
				mockApiResponse({
					data: { success: true, type: FormerMembershipType.COURSE, refId: "c-1", newRefId: "c-new" },
				})
			);

			const success = await store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(api.formerMembershipControllerTransfer).toHaveBeenCalledWith(FormerMembershipType.COURSE, "c-1");
			expect(success).toBe(true);
			expect(store.items).toEqual([roomItem]);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
		});

		it("keeps the item and notifies an error when the request fails", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransfer.mockRejectedValueOnce(new Error("failed"));

			const success = await store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(success).toBe(false);
			expect(store.items).toEqual([courseItem, roomItem]);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
		});

		it("marks only the transferred item as processing while the request runs", async () => {
			const { store } = setup();
			let resolveRequest: (value: ReturnType<typeof mockApiResponse>) => void = () => undefined;
			api.formerMembershipControllerTransfer.mockReturnValueOnce(
				new Promise((resolve) => {
					resolveRequest = resolve;
				}) as never
			);

			const promise = store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(store.isItemProcessing(FormerMembershipType.COURSE, "c-1")).toBe(true);
			expect(store.isItemProcessing(FormerMembershipType.ROOM, "r-1")).toBe(false);

			resolveRequest(mockApiResponse({ data: { success: true, type: FormerMembershipType.COURSE, refId: "c-1" } }));
			await promise;

			expect(store.isItemProcessing(FormerMembershipType.COURSE, "c-1")).toBe(false);
		});
	});

	describe("transferMembership with files that could not be copied", () => {
		it("removes the item and remembers the incomplete transfer instead of notifying success", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransfer.mockResolvedValueOnce(
				mockApiResponse({
					data: {
						success: true,
						type: FormerMembershipType.COURSE,
						refId: "c-1",
						newRefId: "c-new",
						failedFiles: ["arbeitsblatt.pdf"],
					},
				})
			);

			const success = await store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(success).toBe(true);
			expect(store.items).toEqual([roomItem]);
			expect(store.incompleteTransfers).toEqual([
				{ type: FormerMembershipType.COURSE, refId: "c-1", name: "Mathematik 10", failedFiles: ["arbeitsblatt.pdf"] },
			]);
			expect(store.hasIncompleteTransfers).toBe(true);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("removes an incomplete transfer when it is dismissed", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransfer.mockResolvedValueOnce(
				mockApiResponse({
					data: { success: true, type: FormerMembershipType.COURSE, refId: "c-1", failedFiles: ["a.pdf"] },
				})
			);
			await store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			store.dismissIncompleteTransfer(FormerMembershipType.COURSE, "c-1");

			expect(store.incompleteTransfers).toEqual([]);
		});
	});

	describe("transferMembership that takes longer", () => {
		afterEach(() => {
			vi.useRealTimers();
		});

		it("marks the item as slow after a while and resets it when the transfer is done", async () => {
			vi.useFakeTimers();
			const { store } = setup();
			let resolveRequest: (value: ReturnType<typeof mockApiResponse>) => void = () => undefined;
			api.formerMembershipControllerTransfer.mockReturnValueOnce(
				new Promise((resolve) => {
					resolveRequest = resolve;
				}) as never
			);

			const promise = store.transferMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");
			expect(store.isItemSlow(FormerMembershipType.COURSE, "c-1")).toBe(false);

			await vi.advanceTimersByTimeAsync(SLOW_TRANSFER_HINT_MS);
			expect(store.isItemSlow(FormerMembershipType.COURSE, "c-1")).toBe(true);
			expect(store.isItemSlow(FormerMembershipType.ROOM, "r-1")).toBe(false);

			resolveRequest(mockApiResponse({ data: { success: true, type: FormerMembershipType.COURSE, refId: "c-1" } }));
			await promise;

			expect(store.isItemSlow(FormerMembershipType.COURSE, "c-1")).toBe(false);
		});
	});

	describe("transferAllMemberships", () => {
		it("removes all items and notifies success when everything was transferred", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransferAll.mockResolvedValueOnce(
				mockApiResponse({
					data: {
						total: 2,
						transferred: 2,
						failed: 0,
						results: [
							{ success: true, type: FormerMembershipType.COURSE, refId: "c-1", newRefId: "c-2" },
							{ success: true, type: FormerMembershipType.ROOM, refId: "r-1", newRefId: "r-2" },
						],
					},
				})
			);

			const res = await store.transferAllMemberships();

			expect(res?.transferred).toBe(2);
			expect(store.items).toHaveLength(0);
			expect(useNotificationStore().notify).toHaveBeenCalledTimes(1);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
		});

		it("keeps the failed items and notifies only an error when some transfers failed", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransferAll.mockResolvedValueOnce(
				mockApiResponse({
					data: {
						total: 2,
						transferred: 1,
						failed: 1,
						results: [
							{ success: true, type: FormerMembershipType.COURSE, refId: "c-1", newRefId: "c-2" },
							{ success: false, type: FormerMembershipType.ROOM, refId: "r-1", error: "Transfer failed" },
						],
					},
				})
			);

			await store.transferAllMemberships();

			expect(store.items).toEqual([roomItem]);
			expect(useNotificationStore().notify).toHaveBeenCalledTimes(1);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
		});

		it("remembers incomplete transfers and does not notify success for them", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransferAll.mockResolvedValueOnce(
				mockApiResponse({
					data: {
						total: 2,
						transferred: 2,
						failed: 0,
						results: [
							{ success: true, type: FormerMembershipType.COURSE, refId: "c-1", failedFiles: ["a.pdf"] },
							{ success: true, type: FormerMembershipType.ROOM, refId: "r-1" },
						],
					},
				})
			);

			await store.transferAllMemberships();

			expect(store.items).toHaveLength(0);
			expect(store.incompleteTransfers).toEqual([
				{ type: FormerMembershipType.COURSE, refId: "c-1", name: "Mathematik 10", failedFiles: ["a.pdf"] },
			]);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("keeps all items and notifies an error when the request fails", async () => {
			const { store } = setup();
			api.formerMembershipControllerTransferAll.mockRejectedValueOnce(new Error("failed"));

			const res = await store.transferAllMemberships();

			expect(res).toBeUndefined();
			expect(store.items).toEqual([courseItem, roomItem]);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
		});
	});

	describe("discardMembership", () => {
		it("discards a membership, removes it from items, and notifies success", async () => {
			const { store } = setup([courseItem]);
			api.formerMembershipControllerDiscard.mockResolvedValueOnce(mockApiResponse({ data: undefined }));

			const success = await store.discardMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(api.formerMembershipControllerDiscard).toHaveBeenCalledWith(FormerMembershipType.COURSE, "c-1");
			expect(success).toBe(true);
			expect(store.items).toHaveLength(0);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "success" }));
		});

		it("keeps the item and notifies an error when the request fails", async () => {
			const { store } = setup([courseItem]);
			api.formerMembershipControllerDiscard.mockRejectedValueOnce(new Error("failed"));

			const success = await store.discardMembership(FormerMembershipType.COURSE, "c-1", "Mathematik 10");

			expect(success).toBe(false);
			expect(store.items).toEqual([courseItem]);
			expect(useNotificationStore().notify).toHaveBeenCalledWith(expect.objectContaining({ status: "error" }));
		});
	});

	it("dismisses the banner", () => {
		const { store } = setup();

		store.dismissBanner();

		expect(store.isDismissed).toBe(true);
	});
});

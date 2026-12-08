import { ROOM_DELETION_DELAY_MS, ROOM_DELETION_RECONCILE_MS, useRoomStore } from "./room.store";
import { RoomCreateParams, RoomItem } from "@/types/room/Room";
import {
	createTestRoomStore,
	expectNotification,
	mockApi,
	mockApiResponse,
	roomArchivedItemResponseFactory,
	roomItemFactory,
	roomItemResponseFactory,
} from "@@/tests/test-utils";
import {
	RoomApiFactory,
	RoomArchivedItemResponse,
	RoomArchivedListResponse,
	RoomColor,
	RoomCreatedResponse,
	RoomListResponse,
} from "@api-server";
import { runBeforeLogoutTasks, useNotificationStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
import { AxiosResponse } from "axios";
import { setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@api-server");

describe("useRoomStore", () => {
	const roomApiMock = mockApi<ReturnType<typeof RoomApiFactory>>();

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		vi.mocked(RoomApiFactory).mockReturnValue(roomApiMock);
	});

	describe("fetchRooms & fetchRoomsPlain", () => {
		it("should load rooms successfully", async () => {
			const mockRooms = roomItemResponseFactory.buildList(2);
			roomApiMock.roomControllerGetRooms.mockResolvedValue(
				mockApiResponse<RoomListResponse>({ data: { data: mockRooms } })
			);

			const store = useRoomStore();
			const success = await store.fetchRooms();

			expect(success).toBe(true);
			expect(store.rooms).toEqual(mockRooms);
			expect(store.isEmpty).toBe(false);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("should show error notification when fetch fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerGetRooms.mockRejectedValue(new Error("Network error"));

			const success = await useRoomStore().fetchRooms();

			expect(success).toBe(false);
			expect(useRoomStore().rooms).toEqual([]);
			expectNotification("error");
		});

		it("should not notify a failure when loading silently", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerGetRooms.mockRejectedValue(new Error("Network error"));

			const success = await useRoomStore().fetchRooms({ silent: true });

			expect(success).toBe(false);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});
	});

	describe("createRoom", () => {
		const createParams: RoomCreateParams = { name: "New Room", color: RoomColor.BLUE, features: [] };

		it("should create room successfully", async () => {
			roomApiMock.roomControllerCreateRoom.mockResolvedValue(mockApiResponse<RoomCreatedResponse>({ data: undefined }));
			await useRoomStore().createRoom(createParams);
			expect(roomApiMock.roomControllerCreateRoom).toHaveBeenCalled();
		});

		it("should show error notification when create fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerCreateRoom.mockRejectedValue(new Error("Create failed"));
			await useRoomStore().createRoom(createParams);
			expectNotification("error");
		});
	});

	describe("deleteRoom", () => {
		it("should not notify a failure when called silently", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerDeleteRoom.mockRejectedValue(new Error("Failed"));

			const { success } = await useRoomStore().deleteRoom("room-123", { silent: true });

			expect(success).toBe(false);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("should delete room successfully", async () => {
			roomApiMock.roomControllerDeleteRoom.mockResolvedValue(mockApiResponse({ data: undefined }));
			await useRoomStore().deleteRoom("room-123");
			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledWith("room-123");
		});

		it("should show error notification when delete fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerDeleteRoom.mockRejectedValue(new Error("Delete failed"));
			await useRoomStore().deleteRoom("room-123");
			expectNotification("error");
		});
	});

	describe("leaveRoom", () => {
		it("should leave room successfully", async () => {
			roomApiMock.roomControllerLeaveRoom.mockResolvedValue(mockApiResponse({ data: "room-123" }));
			await useRoomStore().leaveRoom("room-123");
			expect(roomApiMock.roomControllerLeaveRoom).toHaveBeenCalledWith("room-123");
		});

		it("should show error notification when leave fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerLeaveRoom.mockRejectedValue(new Error("Leave failed"));
			await useRoomStore().leaveRoom("room-123");
			expectNotification("error");
		});
	});

	describe("fetchArchivedRooms", () => {
		it("should load archived rooms successfully", async () => {
			const mockRooms = roomArchivedItemResponseFactory.buildList(2);
			roomApiMock.roomControllerGetArchivedRooms.mockResolvedValue(
				mockApiResponse<RoomArchivedListResponse>({ data: { data: mockRooms } })
			);

			const store = useRoomStore();
			await store.fetchArchivedRooms();

			expect(store.archivedRooms).toEqual(mockRooms);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("should show error notification when fetch fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerGetArchivedRooms.mockRejectedValue(new Error("Network error"));

			await useRoomStore().fetchArchivedRooms();

			expect(useRoomStore().archivedRooms).toEqual([]);
			expectNotification("error");
		});
	});

	describe("archiveRoom", () => {
		it("should not notify a failure when called silently", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerArchiveRoom.mockRejectedValue(new Error("Failed"));

			const { success } = await useRoomStore().archiveRoom("room-123", { silent: true });

			expect(success).toBe(false);
			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		it("should archive room successfully", async () => {
			roomApiMock.roomControllerArchiveRoom.mockResolvedValue(mockApiResponse({ data: "" }));
			await useRoomStore().archiveRoom("room-123");
			expect(roomApiMock.roomControllerArchiveRoom).toHaveBeenCalledWith("room-123");
		});

		it("should show error notification when archive fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerArchiveRoom.mockRejectedValue(new Error("Archive failed"));
			await useRoomStore().archiveRoom("room-123");
			expectNotification("error");
		});
	});

	describe("unarchiveRoom", () => {
		it("should unarchive room successfully", async () => {
			roomApiMock.roomControllerUnarchiveRoom.mockResolvedValue(mockApiResponse({ data: "" }));
			await useRoomStore().unarchiveRoom("room-123");
			expect(roomApiMock.roomControllerUnarchiveRoom).toHaveBeenCalledWith("room-123");
		});

		it("should show error notification when unarchive fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			roomApiMock.roomControllerUnarchiveRoom.mockRejectedValue(new Error("Unarchive failed"));
			await useRoomStore().unarchiveRoom("room-123");
			expectNotification("error");
		});
	});

	describe("isEmpty", () => {
		it("should be true when no rooms", () => {
			const store = useRoomStore();
			expect(store.isEmpty).toBe(true);
		});

		it("should be false when rooms exist", async () => {
			createTestRoomStore([roomItemFactory.build()]);
			expect(useRoomStore().isEmpty).toBe(false);
		});
	});

	describe("isLoading", () => {
		it("should be true during API call", async () => {
			roomApiMock.roomControllerLeaveRoom.mockResolvedValue(mockApiResponse({ data: "room-123" }));
			const leavePromise = useRoomStore().leaveRoom("room-123");

			expect(useRoomStore().isLoading).toBe(true);
			await leavePromise;
			expect(useRoomStore().isLoading).toBe(false);
		});
	});
	describe("scheduleDeletion", () => {
		const setupRooms = (count = 3) => {
			const store = useRoomStore();
			const items = roomItemFactory.buildList(count);
			store.rooms = [...items];
			roomApiMock.roomControllerDeleteRoom.mockResolvedValue(mockApiResponse({ data: undefined }));
			return { store, items };
		};
		const lastNotification = () => {
			const items = useNotificationStore().notifierItems;
			return items[0];
		};

		const ids = (list: { id: string }[]) => list.map((room) => room.id);
		const target = (room: { id: string; name: string }) => [{ id: room.id, name: room.name }];
		const deferred = <T>() => {
			let resolve: (value: T) => void = () => undefined;
			const promise = new Promise<T>((done) => (resolve = done));
			return { promise, resolve };
		};
		const mockLists = (active: RoomItem[], archived: RoomArchivedItemResponse[] = []) => {
			roomApiMock.roomControllerGetRooms.mockClear();
			roomApiMock.roomControllerGetArchivedRooms.mockClear();
			roomApiMock.roomControllerGetRooms.mockResolvedValue(
				mockApiResponse<RoomListResponse>({ data: { data: active } })
			);
			roomApiMock.roomControllerGetArchivedRooms.mockResolvedValue(
				mockApiResponse<RoomArchivedListResponse>({ data: { data: archived } })
			);
		};
		const fetchCallsFor = (fetchMock: ReturnType<typeof vi.fn>, roomId: string) =>
			fetchMock.mock.calls.filter(([url]) => String(url).endsWith(`/v3/rooms/${roomId}`));

		beforeEach(() => {
			vi.useFakeTimers();
			roomApiMock.roomControllerDeleteRoom.mockReset();
		});

		afterEach(() => {
			// Removes its window listeners and logout hook, so later tests do not reach this store.
			useRoomStore().$dispose();
			vi.useRealTimers();
		});

		it("hides the rooms at once and deletes them only after the delay", async () => {
			const { store, items } = setupRooms();

			const outcome = store.scheduleDeletion([{ id: items[1].id, name: items[1].name }]);

			expect(store.rooms.map((room) => room.id)).toEqual([items[0].id, items[2].id]);
			expect(roomApiMock.roomControllerDeleteRoom).not.toHaveBeenCalled();
			expect(lastNotification().autoClose).toBe(false);
			expect(lastNotification().action).toBeDefined();

			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledWith(items[1].id);
			await expect(outcome).resolves.toEqual({ undone: false, deleted: [items[1].id], failed: [], unknown: [] });
			expect(useNotificationStore().notifierItems).toHaveLength(0);
		});

		it("puts the rooms back at their positions and deletes nothing when undone", async () => {
			const { store, items } = setupRooms(4);

			const outcome = store.scheduleDeletion([
				{ id: items[3].id, name: items[3].name },
				{ id: items[1].id, name: items[1].name },
			]);
			lastNotification().action?.handler();
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			expect(store.rooms.map((room) => room.id)).toEqual(items.map((room) => room.id));
			expect(roomApiMock.roomControllerDeleteRoom).not.toHaveBeenCalled();
			await expect(outcome).resolves.toEqual({ undone: true, deleted: [], failed: [], unknown: [] });
		});

		it("deletes at once when the notification is closed", async () => {
			const { store, items } = setupRooms();

			const outcome = store.scheduleDeletion([{ id: items[0].id, name: items[0].name }]);
			lastNotification().onClose?.();
			await vi.advanceTimersByTimeAsync(0);

			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledTimes(1);
			await expect(outcome).resolves.toMatchObject({ undone: false, deleted: [items[0].id] });
		});

		it("keeps rooms waiting for their deletion hidden when the list is loaded again", async () => {
			const { store, items } = setupRooms();
			roomApiMock.roomControllerGetRooms.mockResolvedValue(
				mockApiResponse<RoomListResponse>({ data: { data: items } })
			);

			void store.scheduleDeletion([{ id: items[0].id, name: items[0].name }]);
			await store.fetchRooms();

			expect(store.rooms.map((room) => room.id)).toEqual([items[1].id, items[2].id]);
		});

		it("reports rooms that could not be deleted and loads the list again", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			const { store, items } = setupRooms();
			roomApiMock.roomControllerDeleteRoom.mockRejectedValue(new Error("Delete failed"));
			roomApiMock.roomControllerGetRooms.mockResolvedValue(
				mockApiResponse<RoomListResponse>({ data: { data: items } })
			);

			const outcome = store.scheduleDeletion([{ id: items[0].id, name: items[0].name }]);
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			await expect(outcome).resolves.toEqual({ undone: false, deleted: [], failed: [items[0].id], unknown: [] });
			expectNotification("error");
			expect(store.rooms.map((room) => room.id)).toEqual(items.map((room) => room.id));
		});

		it("also deletes a room that is not in the list, e.g. an archived one", async () => {
			const { store } = setupRooms();

			const outcome = store.scheduleDeletion([{ id: "archived-room", name: "Alt" }]);
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledWith("archived-room");
			await expect(outcome).resolves.toMatchObject({ deleted: ["archived-room"] });
		});

		it("sends pending deletions while the page is unloaded", async () => {
			const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
			vi.stubGlobal("fetch", fetchMock);
			const { store, items } = setupRooms();

			void store.scheduleDeletion([{ id: items[2].id, name: items[2].name }]);
			window.dispatchEvent(new Event("pagehide"));
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			expect(fetchMock).toHaveBeenCalledWith(
				expect.stringContaining(`/v3/rooms/${items[2].id}`),
				expect.objectContaining({ method: "DELETE", keepalive: true })
			);
			// Sent once: the timer does not delete it a second time.
			expect(roomApiMock.roomControllerDeleteRoom).not.toHaveBeenCalled();
			vi.unstubAllGlobals();
		});

		describe("when deletions overlap", () => {
			it.each([
				{ deleteOrder: [0, 1], undoOrder: [0, 1] },
				{ deleteOrder: [0, 1], undoOrder: [1, 0] },
				{ deleteOrder: [1, 0], undoOrder: [0, 1] },
				{ deleteOrder: [1, 0], undoOrder: [1, 0] },
			])(
				"restores the original order when deleting $deleteOrder and undoing $undoOrder",
				async ({ deleteOrder, undoOrder }) => {
					const { store, items } = setupRooms();
					const undo = new Map<number, () => void>();

					for (const index of deleteOrder) {
						void store.scheduleDeletion(target(items[index]));
						const handler = lastNotification().action?.handler;
						undo.set(index, () => void handler?.());
					}
					undoOrder.forEach((index) => undo.get(index)?.());

					expect(ids(store.rooms)).toEqual(ids(items));
					expect(store.pendingDeletionIds.size).toBe(0);
				}
			);
		});

		it("puts an archived room back into the archived list when undone", async () => {
			const { store, items } = setupRooms();
			const archived = roomArchivedItemResponseFactory.buildList(3);
			store.archivedRooms = [...archived];

			const outcome = store.scheduleDeletion(target(archived[1]));
			expect(ids(store.archivedRooms)).toEqual([archived[0].id, archived[2].id]);
			lastNotification().action?.handler();

			await expect(outcome).resolves.toEqual({ undone: true, deleted: [], failed: [], unknown: [] });
			expect(ids(store.archivedRooms)).toEqual(ids(archived));
			expect(ids(store.rooms)).toEqual(ids(items));
		});

		it("puts back a room whose list was loaded only after its deletion was scheduled", async () => {
			const { store, items } = setupRooms();
			store.rooms = [];
			mockLists(items);

			const outcome = store.scheduleDeletion(target(items[1]));
			await store.fetchRooms();
			expect(ids(store.rooms)).toEqual([items[0].id, items[2].id]);
			lastNotification().action?.handler();

			await expect(outcome).resolves.toMatchObject({ undone: true });
			expect(ids(store.rooms)).toEqual(ids(items));
		});

		it("loads both lists again when undoing a room that is in neither list", async () => {
			const { store, items } = setupRooms();
			const archived = roomArchivedItemResponseFactory.build();
			store.rooms = [];
			mockLists(items, [archived]);

			void store.scheduleDeletion(target(archived));
			lastNotification().action?.handler();
			await vi.advanceTimersByTimeAsync(0);

			expect(store.pendingDeletionIds.size).toBe(0);
			expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalled();
			expect(roomApiMock.roomControllerGetArchivedRooms).toHaveBeenCalled();
			expect(ids(store.archivedRooms)).toEqual([archived.id]);
		});

		it("shows an archived room again and loads the archived list when its deletion fails", async () => {
			vi.spyOn(logger, "error").mockImplementation(vi.fn());
			const { store, items } = setupRooms();
			const archived = roomArchivedItemResponseFactory.buildList(2);
			store.archivedRooms = [...archived];
			mockLists(items, archived);
			roomApiMock.roomControllerDeleteRoom.mockRejectedValue(new Error("Delete failed"));

			const outcome = store.scheduleDeletion(target(archived[0]));
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);

			await expect(outcome).resolves.toEqual({ undone: false, deleted: [], failed: [archived[0].id], unknown: [] });
			expect(roomApiMock.roomControllerGetArchivedRooms).toHaveBeenCalled();
			expect(ids(store.archivedRooms)).toEqual(ids(archived));
			expect(store.pendingDeletionIds.size).toBe(0);
		});

		it("keeps rooms hidden until their deletion request has completed", async () => {
			const { store, items } = setupRooms();
			mockLists(items);
			const request = deferred<AxiosResponse<void>>();
			roomApiMock.roomControllerDeleteRoom.mockReturnValue(request.promise);

			const outcome = store.scheduleDeletion(target(items[0]));
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);
			await store.fetchRooms();

			expect(ids(store.rooms)).toEqual([items[1].id, items[2].id]);
			expect(store.pendingDeletionIds.has(items[0].id)).toBe(true);

			request.resolve(mockApiResponse<void>({ data: undefined }));
			await expect(outcome).resolves.toEqual({ undone: false, deleted: [items[0].id], failed: [], unknown: [] });
			expect(store.pendingDeletionIds.size).toBe(0);
		});

		it("keeps a deleted room out of a list requested before its deletion completed", async () => {
			const { store, items } = setupRooms();
			const list = deferred<AxiosResponse<RoomListResponse>>();
			roomApiMock.roomControllerGetRooms.mockReturnValue(list.promise);

			const outcome = store.scheduleDeletion(target(items[0]));
			const loading = store.fetchRooms();
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);
			await outcome;
			list.resolve(mockApiResponse<RoomListResponse>({ data: { data: items } }));
			await loading;

			expect(ids(store.rooms)).toEqual([items[1].id, items[2].id]);
		});

		it("keeps a deleted archived room out of an archived list requested before its deletion completed", async () => {
			const { store } = setupRooms();
			const archived = roomArchivedItemResponseFactory.buildList(2);
			store.archivedRooms = [...archived];
			const list = deferred<AxiosResponse<RoomArchivedListResponse>>();
			roomApiMock.roomControllerGetArchivedRooms.mockReturnValue(list.promise);

			const outcome = store.scheduleDeletion(target(archived[0]));
			const loading = store.fetchArchivedRooms();
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);
			await outcome;
			list.resolve(mockApiResponse<RoomArchivedListResponse>({ data: { data: archived } }));
			await loading;

			expect(ids(store.archivedRooms)).toEqual([archived[1].id]);
		});

		it("sends each request once when the timer, the notification and pagehide all commit the deletion", async () => {
			const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
			vi.stubGlobal("fetch", fetchMock);
			const { store, items } = setupRooms();
			const request = deferred<AxiosResponse<void>>();
			roomApiMock.roomControllerDeleteRoom.mockReturnValue(request.promise);

			const outcome = store.scheduleDeletion(target(items[0]));
			const { onClose } = lastNotification();
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);
			onClose?.();
			window.dispatchEvent(new Event("pagehide"));
			request.resolve(mockApiResponse<void>({ data: undefined }));

			await expect(outcome).resolves.toMatchObject({ deleted: [items[0].id] });
			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledTimes(1);
			expect(fetchCallsFor(fetchMock, items[0].id)).toHaveLength(0);
			vi.unstubAllGlobals();
		});

		it("sends the requests not sent yet when the page is hidden while a batch is being deleted", async () => {
			const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
			vi.stubGlobal("fetch", fetchMock);
			const { store, items } = setupRooms();
			const request = deferred<AxiosResponse<void>>();
			roomApiMock.roomControllerDeleteRoom.mockReturnValue(request.promise);

			const outcome = store.scheduleDeletion([...target(items[0]), ...target(items[1])]);
			await vi.advanceTimersByTimeAsync(ROOM_DELETION_DELAY_MS);
			window.dispatchEvent(new Event("pagehide"));
			request.resolve(mockApiResponse<void>({ data: undefined }));

			await expect(outcome).resolves.toEqual({
				undone: false,
				deleted: [items[0].id, items[1].id],
				failed: [],
				unknown: [],
			});
			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledTimes(1);
			expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledWith(items[0].id);
			expect(fetchCallsFor(fetchMock, items[0].id)).toHaveLength(0);
			expect(fetchCallsFor(fetchMock, items[1].id)).toHaveLength(1);
			vi.unstubAllGlobals();
		});

		describe("when the user logs out", () => {
			it("sends scheduled deletions while the session is still valid", async () => {
				const { store, items } = setupRooms();

				const outcome = store.scheduleDeletion(target(items[1]));
				const logout = runBeforeLogoutTasks();

				expect(logout).toBeDefined();
				expect(roomApiMock.roomControllerDeleteRoom).toHaveBeenCalledWith(items[1].id);
				await logout;
				await expect(outcome).resolves.toMatchObject({ deleted: [items[1].id] });
			});

			it("does not hold up the logout without pending deletions", async () => {
				setupRooms();

				expect(runBeforeLogoutTasks()).toBeUndefined();
			});
		});

		describe("when the page enters the back/forward cache", () => {
			afterEach(() => {
				vi.unstubAllGlobals();
			});

			it("sends the deletion and handles its outcome", async () => {
				vi.spyOn(logger, "error").mockImplementation(vi.fn());
				vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 500 })));
				const { store, items } = setupRooms();
				mockLists(items);

				const outcome = store.scheduleDeletion(target(items[1]));
				window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));

				await expect(outcome).resolves.toEqual({ undone: false, deleted: [], failed: [items[1].id], unknown: [] });
				expectNotification("error");
				expect(ids(store.rooms)).toEqual(ids(items));
				expect(store.pendingDeletionIds.size).toBe(0);
			});

			it("awaits outcomes arriving after the page is shown again", async () => {
				const response = deferred<Response>();
				vi.stubGlobal("fetch", vi.fn().mockReturnValue(response.promise));
				const { store, items } = setupRooms();
				mockLists([items[0], items[2]]);

				const outcome = store.scheduleDeletion(target(items[1]));
				window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
				window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
				response.resolve(new Response(null, { status: 204 }));

				await expect(outcome).resolves.toEqual({ undone: false, deleted: [items[1].id], failed: [], unknown: [] });
				expect(store.pendingDeletionIds.size).toBe(0);
			});

			it("settles deletions still without an outcome as unknown and loads the lists from the server", async () => {
				vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise(() => undefined)));
				const { store, items } = setupRooms();
				mockLists(items);

				const outcome = store.scheduleDeletion(target(items[1]));
				window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
				window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
				await vi.advanceTimersByTimeAsync(ROOM_DELETION_RECONCILE_MS);

				await expect(outcome).resolves.toEqual({ undone: false, deleted: [], failed: [], unknown: [items[1].id] });
				expect(store.pendingDeletionIds.size).toBe(0);
				expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalled();
				expect(roomApiMock.roomControllerGetArchivedRooms).toHaveBeenCalled();
				expect(ids(store.rooms)).toEqual(ids(items));
			});

			it("removes a room whose deletion succeeds after it was settled as unknown", async () => {
				const response = deferred<Response>();
				vi.stubGlobal("fetch", vi.fn().mockReturnValue(response.promise));
				const { store, items } = setupRooms();
				mockLists(items);

				const outcome = store.scheduleDeletion(target(items[1]));
				window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
				window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
				await vi.advanceTimersByTimeAsync(ROOM_DELETION_RECONCILE_MS);
				await outcome;
				expect(ids(store.rooms)).toEqual(ids(items));

				response.resolve(new Response(null, { status: 204 }));
				await vi.advanceTimersByTimeAsync(0);
				expect(ids(store.rooms)).toEqual([items[0].id, items[2].id]);

				await store.fetchRooms();
				expect(ids(store.rooms)).toEqual([items[0].id, items[2].id]);
			});

			it("reports a room whose deletion fails after it was settled as unknown", async () => {
				const response = deferred<Response>();
				vi.stubGlobal("fetch", vi.fn().mockReturnValue(response.promise));
				const { store, items } = setupRooms();
				mockLists(items);

				const outcome = store.scheduleDeletion(target(items[1]));
				window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
				window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
				await vi.advanceTimersByTimeAsync(ROOM_DELETION_RECONCILE_MS);
				await outcome;
				roomApiMock.roomControllerGetRooms.mockClear();

				response.resolve(new Response(null, { status: 500 }));
				await vi.advanceTimersByTimeAsync(0);

				expectNotification("error");
				expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalled();
				expect(ids(store.rooms)).toEqual(ids(items));
			});
		});
	});
});

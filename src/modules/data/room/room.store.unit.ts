import { ROOM_DELETION_DELAY_MS, useRoomStore } from "./room.store";
import { RoomCreateParams } from "@/types/room/Room";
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
	RoomArchivedListResponse,
	RoomColor,
	RoomCreatedResponse,
	RoomListResponse,
} from "@api-server";
import { useNotificationStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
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

		beforeEach(() => {
			vi.useFakeTimers();
			roomApiMock.roomControllerDeleteRoom.mockReset();
		});

		afterEach(() => {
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
			await expect(outcome).resolves.toEqual({ undone: false, deleted: [items[1].id], failed: [] });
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
			await expect(outcome).resolves.toEqual({ undone: true, deleted: [], failed: [] });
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

			await expect(outcome).resolves.toEqual({ undone: false, deleted: [], failed: [items[0].id] });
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
	});
});

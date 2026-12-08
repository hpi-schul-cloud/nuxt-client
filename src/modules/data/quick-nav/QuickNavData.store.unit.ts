import { useQuickNavDataStore } from "./QuickNavData.store";
import {
	courseMetadataResponseFactory,
	createTestAppStoreWithPermissions,
	createTestEnvStore,
	mockApi,
	mockApiResponse,
	roomArchivedItemResponseFactory,
	roomItemResponseFactory,
	taskResponseFactory,
} from "@@/tests/test-utils";
import * as serverApi from "@api-server";
import {
	CourseMetadataListResponse,
	CoursesApiInterface,
	Permission,
	RoomApiInterface,
	RoomArchivedItemResponse,
	RoomArchivedListResponse,
	RoomItemResponse,
	RoomListResponse,
	TaskApiInterface,
	TaskListResponse,
} from "@api-server";
import { useNotificationStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { logger } from "@util-logger";
import { flushPromises } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

vi.mock("@util-logger");

describe("QuickNavData Store", () => {
	let roomApiMock: Mocked<RoomApiInterface>;
	let courseApiMock: Mocked<CoursesApiInterface>;
	let taskApiMock: Mocked<TaskApiInterface>;

	const setup = (
		options: {
			rooms?: RoomItemResponse[];
			archivedRooms?: RoomArchivedItemResponse[];
			isArchiveEnabled?: boolean;
			permissions?: Permission[];
		} = {}
	) => {
		const pinia = createTestingPinia({ stubActions: false });
		setActivePinia(pinia);
		createTestAppStoreWithPermissions(options.permissions ?? [Permission.TASK_DASHBOARD_VIEW_V3], pinia);
		createTestEnvStore({ FEATURE_ROOM_ARCHIVE_ENABLED: options.isArchiveEnabled ?? false }, undefined, pinia);

		roomApiMock = mockApi<RoomApiInterface>();
		courseApiMock = mockApi<CoursesApiInterface>();
		taskApiMock = mockApi<TaskApiInterface>();
		vi.spyOn(serverApi, "RoomApiFactory").mockReturnValue(roomApiMock);
		vi.spyOn(serverApi, "CoursesApiFactory").mockReturnValue(courseApiMock);
		vi.spyOn(serverApi, "TaskApiFactory").mockReturnValue(taskApiMock);

		roomApiMock.roomControllerGetRooms.mockResolvedValue(
			mockApiResponse<RoomListResponse>({ data: { data: options.rooms ?? [] } })
		);
		roomApiMock.roomControllerGetArchivedRooms.mockResolvedValue(
			mockApiResponse<RoomArchivedListResponse>({ data: { data: options.archivedRooms ?? [] } })
		);
		courseApiMock.courseControllerFindForUser.mockResolvedValue(
			mockApiResponse<CourseMetadataListResponse>({ data: { data: [], total: 0, skip: 0, limit: 99 } })
		);
		taskApiMock.taskControllerFindAll.mockResolvedValue(
			mockApiResponse<TaskListResponse>({ data: { data: [], total: 0, skip: 0, limit: 99 } })
		);

		return useQuickNavDataStore();
	};

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("load", () => {
		it("keeps rooms, courses and tasks as the endpoints return them", async () => {
			const room = roomItemResponseFactory.build();
			const course = courseMetadataResponseFactory.build();
			const task = taskResponseFactory.build();
			const store = setup({ rooms: [room] });
			courseApiMock.courseControllerFindForUser.mockResolvedValue(
				mockApiResponse<CourseMetadataListResponse>({ data: { data: [course], total: 1, skip: 0, limit: 99 } })
			);
			taskApiMock.taskControllerFindAll.mockResolvedValue(
				mockApiResponse<TaskListResponse>({ data: { data: [task], total: 1, skip: 0, limit: 99 } })
			);

			await store.load();

			expect(store.rooms).toEqual([room]);
			expect(store.courses).toEqual([course]);
			expect(store.tasks).toEqual([task]);
		});

		it("does not ask for the member list of any room, as people are not searched", async () => {
			const store = setup({
				rooms: [roomItemResponseFactory.build({ allowedOperations: { getRoomMembers: true } })],
			});

			await store.load();

			expect(roomApiMock.roomControllerGetMembers).not.toHaveBeenCalled();
		});

		describe("for a user who has no tasks, like an admin or an external person", () => {
			it("does not ask for tasks, as the server would refuse", async () => {
				const store = setup({ permissions: [] });

				await store.load();

				expect(taskApiMock.taskControllerFindAll).not.toHaveBeenCalled();
				expect(store.canLoadTasks).toBe(false);
			});

			it("does not report tasks as missing", async () => {
				const store = setup({ permissions: [] });

				await store.load();

				expect(store.failedSources).toEqual([]);
			});
		});

		it("asks for tasks with the teacher's task permission, too", async () => {
			const store = setup({ permissions: [Permission.TASK_DASHBOARD_TEACHER_VIEW_V3] });

			await store.load();

			expect(taskApiMock.taskControllerFindAll).toHaveBeenCalled();
		});

		it("does not notify, as the palette shows what is missing itself", async () => {
			const store = setup();
			roomApiMock.roomControllerGetRooms.mockRejectedValueOnce(new Error("offline"));

			await store.load();

			expect(useNotificationStore().notify).not.toHaveBeenCalled();
		});

		describe("when the tasks span more than one page", () => {
			const setupWithTwoPages = async () => {
				const store = setup();
				taskApiMock.taskControllerFindAll
					.mockResolvedValueOnce(
						mockApiResponse<TaskListResponse>({
							data: { data: taskResponseFactory.buildList(99), total: 100, skip: 0, limit: 99 },
						})
					)
					.mockResolvedValueOnce(
						mockApiResponse<TaskListResponse>({
							data: { data: taskResponseFactory.buildList(1), total: 100, skip: 99, limit: 99 },
						})
					);

				await store.load();

				return store;
			};

			it("asks for the next page", async () => {
				await setupWithTwoPages();

				expect(taskApiMock.taskControllerFindAll).toHaveBeenNthCalledWith(2, 99, 99);
			});

			it("keeps the tasks of every page", async () => {
				const store = await setupWithTwoPages();

				expect(store.tasks).toHaveLength(100);
			});
		});

		it("stops at 500 courses", async () => {
			const store = setup();
			courseApiMock.courseControllerFindForUser.mockImplementation(async (skip = 0, limit = 99) =>
				mockApiResponse<CourseMetadataListResponse>({
					data: { data: courseMetadataResponseFactory.buildList(limit), total: 2000, skip, limit },
				})
			);

			await store.load();

			expect(store.courses).toHaveLength(500);
			expect(courseApiMock.courseControllerFindForUser).toHaveBeenCalledTimes(6);
		});

		describe("when one source fails", () => {
			const setupWithFailingTasks = async () => {
				const store = setup({ rooms: [roomItemResponseFactory.build()] });
				taskApiMock.taskControllerFindAll.mockRejectedValue(new Error("network"));

				await store.load();

				return store;
			};

			it("reports which source is missing", async () => {
				const store = await setupWithFailingTasks();

				expect(store.failedSources).toEqual(["tasks"]);
			});

			it("keeps the results of the other sources", async () => {
				const store = await setupWithFailingTasks();

				expect(store.rooms).toHaveLength(1);
			});

			it("stops loading", async () => {
				const store = await setupWithFailingTasks();

				expect(store.isLoading).toBe(false);
			});

			it("logs the error", async () => {
				await setupWithFailingTasks();

				expect(logger.error).toHaveBeenCalledWith(expect.any(Error));
			});
		});

		it("keeps the rooms loaded before when they cannot be loaded again", async () => {
			const room = roomItemResponseFactory.build();
			const store = setup({ rooms: [room] });
			await store.load();
			roomApiMock.roomControllerGetRooms.mockRejectedValueOnce(new Error("offline"));

			await store.load();

			expect(store.failedSources).toEqual(["rooms"]);
			expect(store.rooms).toEqual([room]);
		});

		it("shares one request between calls that overlap", async () => {
			const store = setup();

			await Promise.all([store.load(), store.load()]);

			expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalledTimes(1);
		});

		it("loads rooms, courses and tasks again every time", async () => {
			const store = setup();

			await store.load();
			await store.load();

			expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalledTimes(2);
			expect(courseApiMock.courseControllerFindForUser).toHaveBeenCalledTimes(2);
			expect(taskApiMock.taskControllerFindAll).toHaveBeenCalledTimes(2);
		});
	});

	describe("archived rooms", () => {
		it("does not ask for them when the room archive is disabled", async () => {
			const store = setup({ isArchiveEnabled: false });

			await store.load();

			expect(roomApiMock.roomControllerGetArchivedRooms).not.toHaveBeenCalled();
			expect(store.archivedRooms).toEqual([]);
		});

		describe("when the room archive is enabled", () => {
			const archived = () => roomArchivedItemResponseFactory.build();

			it("loads them from their own list", async () => {
				const archivedRoom = archived();
				const store = setup({ archivedRooms: [archivedRoom], isArchiveEnabled: true });

				await store.load();

				expect(store.archivedRooms).toEqual([archivedRoom]);
			});

			it("does not hold up the rooms in use", async () => {
				const room = roomItemResponseFactory.build();
				const store = setup({ rooms: [room], isArchiveEnabled: true });
				let answerArchive: (response: ReturnType<typeof mockApiResponse<RoomArchivedListResponse>>) => void = () =>
					undefined;
				roomApiMock.roomControllerGetArchivedRooms.mockReturnValueOnce(
					new Promise((resolve) => {
						answerArchive = resolve;
					})
				);

				const loading = store.load();
				await flushPromises();

				expect(store.rooms).toEqual([room]);
				expect(store.archivedRooms).toEqual([]);
				expect(store.isLoading).toBe(false);

				await loading;
				const archivedRoom = archived();
				answerArchive(mockApiResponse<RoomArchivedListResponse>({ data: { data: [archivedRoom] } }));
				await flushPromises();

				expect(store.archivedRooms).toEqual([archivedRoom]);
			});

			it("does not keep a retry waiting while they are still on their way", async () => {
				const store = setup({ isArchiveEnabled: true });
				roomApiMock.roomControllerGetArchivedRooms.mockReturnValueOnce(new Promise(() => undefined));
				roomApiMock.roomControllerGetRooms.mockRejectedValueOnce(new Error("offline"));
				await store.load();

				await store.load();

				expect(roomApiMock.roomControllerGetRooms).toHaveBeenCalledTimes(2);
				expect(store.failedSources).toEqual([]);
			});

			it("drops an answer that arrives after a newer one", async () => {
				const store = setup({ isArchiveEnabled: true });
				let answerFirst: (response: ReturnType<typeof mockApiResponse<RoomArchivedListResponse>>) => void = () =>
					undefined;
				roomApiMock.roomControllerGetArchivedRooms.mockReturnValueOnce(
					new Promise((resolve) => {
						answerFirst = resolve;
					})
				);
				const newer = archived();
				roomApiMock.roomControllerGetArchivedRooms.mockResolvedValueOnce(
					mockApiResponse<RoomArchivedListResponse>({ data: { data: [newer] } })
				);

				await store.load();
				await store.load();
				await flushPromises();
				answerFirst(mockApiResponse<RoomArchivedListResponse>({ data: { data: [archived()] } }));
				await flushPromises();

				expect(store.archivedRooms).toEqual([newer]);
			});

			describe("when they cannot be loaded", () => {
				const setupWithFailingArchive = async () => {
					const archivedRoom = archived();
					const store = setup({ archivedRooms: [archivedRoom], isArchiveEnabled: true });
					await store.load();
					roomApiMock.roomControllerGetArchivedRooms.mockRejectedValueOnce(new Error("offline"));

					await store.load();

					return { store, archivedRoom };
				};

				it("keeps the archived rooms loaded before", async () => {
					const { store, archivedRoom } = await setupWithFailingArchive();

					expect(store.archivedRooms).toEqual([archivedRoom]);
				});

				it("does not report the rooms as missing", async () => {
					const { store } = await setupWithFailingArchive();

					expect(store.failedSources).toEqual([]);
				});
			});
		});
	});
});

import { noDebounceLoadingOptions, useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import {
	CourseMetadataResponse,
	CoursesApiFactory,
	RoomApiFactory,
	RoomArchivedItemResponse,
	RoomItemResponse,
	TaskApiFactory,
	TaskResponse,
} from "@api-server";
import { useEnvConfig } from "@data-env";
import { defineStore } from "pinia";
import { ref } from "vue";

export type QuickNavSource = "rooms" | "courses" | "tasks";

const PAGE_SIZE = 99; // the server's maximum page size
const MAX_ITEMS_PER_KIND = 500;

type Page<T> = { data: { data: T[]; total: number } };

const fetchAllPages = async <T>(fetchPage: (skip: number, limit: number) => Promise<Page<T>>): Promise<T[]> => {
	const items: T[] = [];
	let total = Infinity;

	while (items.length < Math.min(total, MAX_ITEMS_PER_KIND)) {
		const { data } = await fetchPage(items.length, PAGE_SIZE);
		if (data.data.length === 0) break;

		items.push(...data.data);
		total = data.total;
	}

	return items.slice(0, MAX_ITEMS_PER_KIND);
};

/**
 * What the quick navigation searches: the rooms, courses and open tasks of the user, as the existing
 * endpoints return them. Loaded when the palette opens and kept in memory; each list keeps its last
 * result when a request fails. The palette shows its own warning, so no notification is raised.
 */
export const useQuickNavDataStore = defineStore("quickNavData", () => {
	const roomApi = RoomApiFactory(undefined, "/v3", $axios);
	const courseApi = CoursesApiFactory(undefined, "/v3", $axios);
	const taskApi = TaskApiFactory(undefined, "/v3", $axios);
	const { execute } = useSafeAxiosTask();

	const rooms = ref<RoomItemResponse[]>([]);
	const archivedRooms = ref<RoomArchivedItemResponse[]>([]);
	const courses = ref<CourseMetadataResponse[]>([]);
	const tasks = ref<TaskResponse[]>([]);
	const isLoading = ref(false);
	/** which sources could not be loaded, so the palette can say what is missing */
	const failedSources = ref<QuickNavSource[]>([]);

	let pendingLoad: Promise<void> | undefined;

	/** resolves to whether the request succeeded; a failed request leaves the previous result in place */
	const loadInto = async <T>(target: { value: T }, request: () => Promise<T>): Promise<boolean> => {
		const { success, result } = await execute(request, undefined, noDebounceLoadingOptions);
		if (success) target.value = result;

		return success;
	};

	const loadRooms = () => loadInto(rooms, async () => (await roomApi.roomControllerGetRooms()).data.data);

	const loadCourses = () =>
		loadInto(courses, () => fetchAllPages((skip, limit) => courseApi.courseControllerFindForUser(skip, limit)));

	const loadTasks = () =>
		loadInto(tasks, () => fetchAllPages((skip, limit) => taskApi.taskControllerFindAll(skip, limit)));

	/**
	 * With the archive feature on, the room list leaves archived rooms out and they come from a list of
	 * their own. They are extras: they do not hold up the rooms people work in, and a failure is not
	 * reported as missing rooms.
	 */
	const loadArchivedRooms = async (): Promise<void> => {
		if (!useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED) {
			archivedRooms.value = [];
			return;
		}

		await loadInto(archivedRooms, async () => (await roomApi.roomControllerGetArchivedRooms()).data.data);
	};

	const fetchAll = async (): Promise<void> => {
		isLoading.value = true;

		const archived = loadArchivedRooms();
		const sources: QuickNavSource[] = ["rooms", "courses", "tasks"];
		const succeeded = await Promise.all([loadRooms(), loadCourses(), loadTasks()]);

		failedSources.value = sources.filter((_source, index) => !succeeded[index]);
		// the spinner is for what people came for; archived rooms that are still on their way just appear
		isLoading.value = false;

		// still part of this load, so a load that overlaps it cannot write older archived rooms over newer ones
		await archived;
	};

	/** runs on every open; overlapping calls share one load, and the previous lists stay until the new ones arrive */
	const load = (): Promise<void> => {
		pendingLoad ??= fetchAll().finally(() => {
			pendingLoad = undefined;
		});

		return pendingLoad;
	};

	return { rooms, archivedRooms, courses, tasks, isLoading, failedSources, load };
});

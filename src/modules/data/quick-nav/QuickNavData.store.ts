import { noDebounceLoadingOptions, useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import {
	CourseMetadataResponse,
	CoursesApiFactory,
	Permission,
	RoomApiFactory,
	RoomArchivedItemResponse,
	RoomItemResponse,
	TaskApiFactory,
	TaskResponse,
} from "@api-server";
import { useAppStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

export type QuickNavSource = "rooms" | "courses" | "tasks";

const PAGE_SIZE = 99; // the server's maximum page size
const MAX_ITEMS_PER_KIND = 500;
/** the server answers the task list only with one of these, the same ones the sidebar asks for the task page */
const TASK_PERMISSIONS = [Permission.TASK_DASHBOARD_VIEW_V3, Permission.TASK_DASHBOARD_TEACHER_VIEW_V3];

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

	/** admins and external persons, for example, have no tasks; asking for them would only fail */
	const canLoadTasks = computed(() =>
		TASK_PERMISSIONS.some((permission) => useAppStore().userPermissions.includes(permission))
	);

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

	const loadTasks = async (): Promise<boolean> => {
		if (!canLoadTasks.value) {
			tasks.value = [];
			return true;
		}

		return loadInto(tasks, () => fetchAllPages((skip, limit) => taskApi.taskControllerFindAll(skip, limit)));
	};

	/** counts the requests for archived rooms, so only the answer to the latest one is kept */
	let archiveRequest = 0;

	/**
	 * With the archive feature on, the room list leaves archived rooms out and they come from a list of
	 * their own. They are extras: they do not hold up the rooms people work in, a failure is not
	 * reported as missing rooms, and a slow answer does not keep the next load (or a retry) waiting.
	 */
	const loadArchivedRooms = async (): Promise<void> => {
		const request = ++archiveRequest;
		if (!useEnvConfig().value.FEATURE_ROOM_ARCHIVE_ENABLED) {
			archivedRooms.value = [];
			return;
		}

		const { success, result } = await execute(
			async () => (await roomApi.roomControllerGetArchivedRooms()).data.data,
			undefined,
			noDebounceLoadingOptions
		);
		// an answer that arrives after a newer request was sent is older than what that one will bring
		if (success && request === archiveRequest) archivedRooms.value = result;
	};

	const fetchAll = async (): Promise<void> => {
		isLoading.value = true;

		void loadArchivedRooms();
		const sources: QuickNavSource[] = ["rooms", "courses", "tasks"];
		const succeeded = await Promise.all([loadRooms(), loadCourses(), loadTasks()]);

		failedSources.value = sources.filter((_source, index) => !succeeded[index]);
		// the spinner is for what people came for; archived rooms that are still on their way just appear
		isLoading.value = false;
	};

	/** runs on every open; overlapping calls share one load, and the previous lists stay until the new ones arrive */
	const load = (): Promise<void> => {
		pendingLoad ??= fetchAll().finally(() => {
			pendingLoad = undefined;
		});

		return pendingLoad;
	};

	return { rooms, archivedRooms, courses, tasks, canLoadTasks, isLoading, failedSources, load };
});

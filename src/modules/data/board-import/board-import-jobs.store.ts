import { $axios } from "@/utils/api";
import {
	BoardImportApiFactory,
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportTargetType,
} from "@api-board-import";
import { createEventHook, useTimeoutPoll } from "@vueuse/core";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

const POLL_INTERVAL_MS = 2000;
// The open jobs are among the newest jobs of the target, so one page is sufficient.
const MAX_JOBS = 20;

export const isBoardImportJobOpen = (job: BoardImportJobResponse): boolean =>
	job.status === BoardImportJobStatus.WAITING || job.status === BoardImportJobStatus.RUNNING;

export const useBoardImportJobsStore = defineStore("boardImportJobsStore", () => {
	const boardImportApi = BoardImportApiFactory(undefined, "/v3", $axios);

	const jobs = ref<BoardImportJobResponse[]>([]);
	const hasFetchError = ref(false);
	const jobEnded = createEventHook<BoardImportJobResponse>();

	let target: { type: BoardImportTargetType; id: string } | undefined;
	// A response that was requested before the target or the jobs changed must not overwrite them.
	let generation = 0;

	const openJobs = computed(() => jobs.value.filter(isBoardImportJobOpen));
	const openBoardIds = computed(() => openJobs.value.flatMap((job) => (job.boardId ? [job.boardId] : [])));

	const setJobs = (fetchedJobs: BoardImportJobResponse[]): void => {
		const openJobIds = new Set(openJobs.value.map((job) => job.id));
		const endedJobs = fetchedJobs.filter((job) => openJobIds.has(job.id) && !isBoardImportJobOpen(job));

		jobs.value = fetchedJobs;
		endedJobs.forEach((job) => jobEnded.trigger(job));
	};

	const fetchJobs = async (): Promise<void> => {
		if (!target) {
			pause();

			return;
		}

		const requestGeneration = generation;
		try {
			const response = await boardImportApi.boardImportControllerGetJobs(target.type, target.id, 0, MAX_JOBS);
			if (requestGeneration !== generation) return;

			hasFetchError.value = false;
			setJobs(response.data.data);
		} catch {
			if (requestGeneration !== generation) return;

			hasFetchError.value = true;
		}

		if (openJobs.value.length === 0) {
			pause();
		}
	};

	const { pause, resume } = useTimeoutPoll(fetchJobs, POLL_INTERVAL_MS, {
		immediate: false,
		immediateCallback: true,
	});

	const reset = (): void => {
		generation++;
		pause();
		jobs.value = [];
		hasFetchError.value = false;
	};

	const watchTarget = (type: BoardImportTargetType, id: string): void => {
		reset();
		target = { type, id };
		resume();
	};

	const unwatchTarget = (): void => {
		reset();
		target = undefined;
	};

	const addJob = (job: BoardImportJobResponse): void => {
		generation++;
		jobs.value = [job, ...jobs.value];
		resume();
	};

	return { jobs, openJobs, openBoardIds, hasFetchError, watchTarget, unwatchTarget, addJob, onJobEnded: jobEnded.on };
});

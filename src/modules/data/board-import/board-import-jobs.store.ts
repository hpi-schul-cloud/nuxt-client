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
	const failureDetailsJob = ref<BoardImportJobResponse>();
	const jobEnded = createEventHook<BoardImportJobResponse>();

	let target: { type: BoardImportTargetType; id: string } | undefined;
	// Only the response to the newest request can change the jobs. A change of the target or of the jobs also makes
	// a pending response outdated. The first request after a resume can run at the same time as the next poll.
	let generation = 0;

	const openJobs = computed(() => jobs.value.filter(isBoardImportJobOpen));
	// A job that is open or failed shows as a tile. The tile stands in place of the board of the job.
	const tileJobs = computed(() =>
		jobs.value.filter((job) => isBoardImportJobOpen(job) || job.status === BoardImportJobStatus.FAILED)
	);
	// The same ids give the same array, so that a list of boards that this filters does not change at each poll.
	const tileBoardIds = computed<string[]>((previousIds) => {
		const ids = tileJobs.value.flatMap((job) => (job.boardId ? [job.boardId] : []));
		const isUnchanged =
			previousIds !== undefined &&
			previousIds.length === ids.length &&
			ids.every((id, index) => id === previousIds[index]);

		return isUnchanged ? previousIds : ids;
	});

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

		const requestGeneration = ++generation;
		try {
			const response = await boardImportApi.boardImportControllerGetJobs(target.type, target.id, 0, MAX_JOBS);
			if (requestGeneration !== generation) return;

			hasFetchError.value = false;
			setJobs(response.data.data);
			if (openJobs.value.length === 0) {
				pause();
			}
		} catch {
			if (requestGeneration !== generation) return;

			// Without a response, the page cannot know if a job is open, so it tries again.
			hasFetchError.value = true;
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
		failureDetailsJob.value = undefined;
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

	const addJob = (job: BoardImportJobResponse, targetType: BoardImportTargetType, targetId: string): void => {
		if (target?.type !== targetType || target.id !== targetId) return;
		// A job that a poll has already loaded is newer than the start response.
		if (jobs.value.some((item) => item.id === job.id)) return;

		generation++;
		jobs.value = [job, ...jobs.value];
		resume();
	};

	const hideJob = async (jobId: string): Promise<void> => {
		await boardImportApi.boardImportControllerHideJob(jobId);

		generation++;
		jobs.value = jobs.value.filter((job) => job.id !== jobId);
	};

	const showFailureDetails = (job: BoardImportJobResponse): void => {
		failureDetailsJob.value = job;
	};

	const closeFailureDetails = (): void => {
		failureDetailsJob.value = undefined;
	};

	return {
		jobs,
		openJobs,
		tileJobs,
		tileBoardIds,
		hasFetchError,
		failureDetailsJob,
		watchTarget,
		unwatchTarget,
		addJob,
		hideJob,
		showFailureDetails,
		closeFailureDetails,
		onJobEnded: jobEnded.on,
	};
});

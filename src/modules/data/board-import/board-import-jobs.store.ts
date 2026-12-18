import { hasBoardImportJobMissingCardContent } from "./board-import-note";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import { $axios } from "@/utils/api";
import {
	BoardImportApiFactory,
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportTargetType,
} from "@api-board-import";
import { logger } from "@util-logger";
import { createEventHook, useTimeoutFn } from "@vueuse/core";
import { isAxiosError } from "axios";
import { defineStore } from "pinia";
import { computed, ref } from "vue";

const POLL_INTERVAL_MS = 2000;
const MAX_RETRY_INTERVAL_MS = 30000;
// A 401 can go away without a page reload, for example after a new login in another tab.
const RETRYABLE_CLIENT_ERROR_STATUSES: number[] = [
	HttpStatusCode.Unauthorized,
	HttpStatusCode.RequestTimeout,
	HttpStatusCode.TooManyRequests,
];
// The maximum page size of the server.
const PAGE_SIZE = 100;

export const isBoardImportJobOpen = (job: BoardImportJobResponse): boolean =>
	job.status === BoardImportJobStatus.WAITING || job.status === BoardImportJobStatus.RUNNING;

// The same ids give the same array, so that what depends on the ids does not change at each poll.
const keepUnchangedIds = (ids: string[], previousIds?: string[]): string[] => {
	const isUnchanged =
		previousIds !== undefined &&
		previousIds.length === ids.length &&
		ids.every((id, index) => id === previousIds[index]);

	return isUnchanged ? previousIds : ids;
};

// The same request gets the same answer for a client error, for example for a target that the user cannot read.
const isPermanentError = (error: unknown): boolean => {
	const status = isAxiosError(error) ? error.response?.status : undefined;

	return status !== undefined && status >= 400 && status < 500 && !RETRYABLE_CLIENT_ERROR_STATUSES.includes(status);
};

export const useBoardImportJobsStore = defineStore("boardImportJobsStore", () => {
	const boardImportApi = BoardImportApiFactory(undefined, "/v3", $axios);

	const jobs = ref<BoardImportJobResponse[]>([]);
	const hasFetchError = ref(false);
	const failureDetailsJob = ref<BoardImportJobResponse>();
	const reportJob = ref<BoardImportJobResponse>();
	// One event for each response, with all jobs that ended since the response before.
	const jobsEnded = createEventHook<[jobs: BoardImportJobResponse[]]>();
	// The failed job gives the source and the link to the form of the new import.
	const newImportRequested = createEventHook<BoardImportJobResponse>();

	let target: { type: BoardImportTargetType; id: string } | undefined;
	// Only the response to the newest request can change the jobs and schedule the next request. A change of the
	// target or of the jobs also makes a pending response outdated.
	let generation = 0;
	let isPolling = false;
	let failedFetchCount = 0;

	const openJobs = computed(() => jobs.value.filter(isBoardImportJobOpen));
	// A job that is open or failed shows as a tile. The tile stands in place of the board of the job.
	const tileJobs = computed(() =>
		jobs.value.filter((job) => isBoardImportJobOpen(job) || job.status === BoardImportJobStatus.FAILED)
	);
	const tileBoardIds = computed<string[]>((previousIds) =>
		keepUnchangedIds(
			tileJobs.value.flatMap((job) => (job.boardId ? [job.boardId] : [])),
			previousIds
		)
	);
	// Only the newest finished job of a board counts: showReportOfBoard opens this job.
	const getFinishedBoardIds = (isIncluded: (job: BoardImportJobResponse) => boolean = () => true): string[] => {
		const checkedBoardIds = new Set<string>();

		return jobs.value.flatMap((job) => {
			if (job.status !== BoardImportJobStatus.FINISHED || !job.boardId || checkedBoardIds.has(job.boardId)) {
				return [];
			}
			checkedBoardIds.add(job.boardId);
			const boardIds = isIncluded(job) ? [job.boardId] : [];

			return boardIds;
		});
	};
	// A finished job is the report of its board.
	const reportBoardIds = computed<string[]>((previousIds) => keepUnchangedIds(getFinishedBoardIds(), previousIds));
	// The board of the job is incomplete when content of a card is missing. This describes the import, so it stays
	// when the user changes the board.
	const incompleteBoardIds = computed<string[]>((previousIds) =>
		keepUnchangedIds(getFinishedBoardIds(hasBoardImportJobMissingCardContent), previousIds)
	);

	const setJobs = (fetchedJobs: BoardImportJobResponse[]): void => {
		const openJobIds = new Set(openJobs.value.map((job) => job.id));
		const endedJobs = fetchedJobs.filter((job) => openJobIds.has(job.id) && !isBoardImportJobOpen(job));

		jobs.value = fetchedJobs;
		if (endedJobs.length > 0) jobsEnded.trigger(endedJobs);
	};

	const fetchAllJobs = async (type: BoardImportTargetType, id: string): Promise<BoardImportJobResponse[]> => {
		const fetchedJobs = new Map<string, BoardImportJobResponse>();
		let skip = 0;
		let total = Infinity;
		while (skip < total) {
			const response = await boardImportApi.boardImportControllerGetJobs(type, id, skip, PAGE_SIZE);
			// A job removed between two requests moves the older jobs to the previous page, so a job can be skipped.
			if (skip > 0 && response.data.total < total) {
				fetchedJobs.clear();
				skip = 0;
				total = Infinity;
				continue;
			}

			const page = response.data.data;
			if (page.length === 0) break;

			// A job created between two requests moves the older jobs to the next page, so a job can come twice.
			page.forEach((job) => {
				if (!fetchedJobs.has(job.id)) fetchedJobs.set(job.id, job);
			});
			skip += page.length;
			total = response.data.total;
		}

		const allJobs = [...fetchedJobs.values()];

		return allJobs;
	};

	// Each failed request in a row doubles the time to the next request.
	const getPollInterval = (): number =>
		Math.min(POLL_INTERVAL_MS * 2 ** Math.max(failedFetchCount - 1, 0), MAX_RETRY_INTERVAL_MS);

	const fetchJobs = async (): Promise<void> => {
		cancelNextFetch();
		if (!target) return;

		isPolling = true;
		const requestGeneration = ++generation;
		try {
			const fetchedJobs = await fetchAllJobs(target.type, target.id);
			if (requestGeneration !== generation) return;

			hasFetchError.value = false;
			failedFetchCount = 0;
			setJobs(fetchedJobs);
			isPolling = openJobs.value.length > 0;
		} catch (error) {
			logger.error(error);
			if (requestGeneration !== generation) return;

			hasFetchError.value = true;
			// Without a response, the page cannot know if a job is open, so it tries again.
			isPolling = !isPermanentError(error);
			if (isPolling) failedFetchCount++;
		}
		if (isPolling) scheduleNextFetch();
	};

	const { start: scheduleNextFetch, stop: cancelNextFetch } = useTimeoutFn(fetchJobs, getPollInterval, {
		immediate: false,
	});

	const reset = (): void => {
		generation++;
		isPolling = false;
		cancelNextFetch();
		jobs.value = [];
		hasFetchError.value = false;
		failedFetchCount = 0;
		failureDetailsJob.value = undefined;
		reportJob.value = undefined;
	};

	const watchTarget = (type: BoardImportTargetType, id: string): void => {
		reset();
		target = { type, id };
		void fetchJobs();
	};

	const unwatchTarget = (): void => {
		reset();
		target = undefined;
	};

	const addJob = (job: BoardImportJobResponse, targetType: BoardImportTargetType, targetId: string): void => {
		if (target?.type !== targetType || target.id !== targetId) return;
		// A job that a poll has already loaded is newer than the start response.
		if (jobs.value.some((item) => item.id === job.id)) return;

		jobs.value = [job, ...jobs.value];
		// The start request reached the server, so load the jobs now, without the wait after failed requests.
		failedFetchCount = 0;
		void fetchJobs();
	};

	const hideJob = async (jobId: string): Promise<void> => {
		await boardImportApi.boardImportControllerHideJob(jobId);

		generation++;
		jobs.value = jobs.value.filter((job) => job.id !== jobId);
		// The outdated response does not schedule the next request.
		if (isPolling) scheduleNextFetch();
	};

	const showFailureDetails = (job: BoardImportJobResponse): void => {
		failureDetailsJob.value = job;
	};

	const closeFailureDetails = (): void => {
		failureDetailsJob.value = undefined;
	};

	const startNewImport = (job: BoardImportJobResponse): void => {
		failureDetailsJob.value = undefined;
		newImportRequested.trigger(job);
	};

	const showReport = (job: BoardImportJobResponse): void => {
		reportJob.value = job;
	};

	// The jobs are sorted with the newest first, so a board gets the report of its newest import.
	const showReportOfBoard = (boardId: string): void => {
		reportJob.value = jobs.value.find((job) => job.status === BoardImportJobStatus.FINISHED && job.boardId === boardId);
	};

	const closeReport = (): void => {
		reportJob.value = undefined;
	};

	return {
		jobs,
		tileJobs,
		tileBoardIds,
		hasFetchError,
		failureDetailsJob,
		reportJob,
		reportBoardIds,
		incompleteBoardIds,
		watchTarget,
		unwatchTarget,
		addJob,
		hideJob,
		showFailureDetails,
		closeFailureDetails,
		startNewImport,
		showReport,
		showReportOfBoard,
		closeReport,
		onJobsEnded: jobsEnded.on,
		onNewImportRequested: newImportRequested.on,
	};
});

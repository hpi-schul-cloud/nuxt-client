import { hasBoardImportJobMissingCardContent } from "./board-import-note";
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

export const useBoardImportJobsStore = defineStore("boardImportJobsStore", () => {
	const boardImportApi = BoardImportApiFactory(undefined, "/v3", $axios);

	const jobs = ref<BoardImportJobResponse[]>([]);
	const hasFetchError = ref(false);
	const failureDetailsJob = ref<BoardImportJobResponse>();
	const reportJob = ref<BoardImportJobResponse>();
	const jobEnded = createEventHook<BoardImportJobResponse>();
	// The failed job gives the source and the link to the form of the new import.
	const newImportRequested = createEventHook<BoardImportJobResponse>();

	let target: { type: BoardImportTargetType; id: string } | undefined;
	// Only the response to the newest request can change the jobs. A change of the target or of the jobs also makes
	// a pending response outdated. The first request after a resume can run at the same time as the next poll.
	let generation = 0;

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
		endedJobs.forEach((job) => jobEnded.trigger(job));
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

	const fetchJobs = async (): Promise<void> => {
		if (!target) {
			pause();

			return;
		}

		const requestGeneration = ++generation;
		try {
			const fetchedJobs = await fetchAllJobs(target.type, target.id);
			if (requestGeneration !== generation) return;

			hasFetchError.value = false;
			setJobs(fetchedJobs);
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
		reportJob.value = undefined;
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
		openJobs,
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
		onJobEnded: jobEnded.on,
		onNewImportRequested: newImportRequested.on,
	};
});

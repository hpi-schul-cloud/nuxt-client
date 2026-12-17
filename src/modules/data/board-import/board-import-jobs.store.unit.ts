import { useBoardImportJobsStore } from "./board-import-jobs.store";
import { initializeAxios } from "@/utils/api";
import {
	axiosErrorFactory,
	boardImportJobResponseFactory,
	mockApi,
	mockApiResponse,
	mockAxiosInstance,
} from "@@/tests/test-utils";
import * as boardImportApiModule from "@api-board-import";
import {
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportNoteType,
	BoardImportTargetType,
} from "@api-board-import";
import { createPinia, setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("useBoardImportJobsStore", () => {
	let boardImportApi: Mocked<boardImportApiModule.BoardImportApiInterface>;

	const targetType = BoardImportTargetType.ROOM;
	const targetId = "room-id";

	const mockJobsResponse = (jobs: BoardImportJobResponse[]) =>
		mockApiResponse({ data: { data: jobs, total: jobs.length, skip: 0, limit: 20 } });

	beforeEach(() => {
		vi.useFakeTimers();
		setActivePinia(createPinia());
		initializeAxios(mockAxiosInstance());

		boardImportApi = mockApi<boardImportApiModule.BoardImportApiInterface>();
		vi.spyOn(boardImportApiModule, "BoardImportApiFactory").mockReturnValue(boardImportApi);
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const setup = (jobs: BoardImportJobResponse[] = []) => {
		boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse(jobs));
		const store = useBoardImportJobsStore();
		const onJobsEnded = vi.fn();
		store.onJobsEnded(onJobsEnded);

		return { store, onJobsEnded };
	};

	const setupWatchedTarget = async (jobs: BoardImportJobResponse[] = []) => {
		const result = setup(jobs);
		result.store.watchTarget(targetType, targetId);
		await vi.advanceTimersByTimeAsync(0);

		return result;
	};

	const setupFailingPoll = async (error: Error) => {
		const result = await setupWatchedTarget([
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }),
		]);
		boardImportApi.boardImportControllerGetJobs.mockClear();
		boardImportApi.boardImportControllerGetJobs.mockRejectedValue(error);

		return result;
	};

	describe("watchTarget", () => {
		it("should load the jobs of the target", async () => {
			const jobs = boardImportJobResponseFactory.buildList(2, { status: BoardImportJobStatus.FINISHED });

			const { store } = await setupWatchedTarget(jobs);

			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledWith(
				targetType,
				targetId,
				0,
				expect.any(Number)
			);
			expect(store.jobs).toEqual(jobs);
		});

		describe("when the target has more jobs than one page", () => {
			const setupPages = async () => {
				const firstPage = boardImportJobResponseFactory.buildList(2, { status: BoardImportJobStatus.FINISHED });
				const secondPage = boardImportJobResponseFactory.buildList(1, { status: BoardImportJobStatus.FINISHED });
				const { store } = setup();
				boardImportApi.boardImportControllerGetJobs
					.mockResolvedValueOnce(mockApiResponse({ data: { data: firstPage, total: 3, skip: 0, limit: 2 } }))
					.mockResolvedValueOnce(
						mockApiResponse({ data: { data: [firstPage[1], ...secondPage], total: 4, skip: 2, limit: 2 } })
					);

				store.watchTarget(targetType, targetId);
				await vi.advanceTimersByTimeAsync(0);

				return { store, firstPage, secondPage };
			};

			it("should load the next pages until it has the total", async () => {
				await setupPages();

				expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);
				expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenLastCalledWith(
					targetType,
					targetId,
					2,
					expect.any(Number)
				);
			});

			it("should keep each job once", async () => {
				const { store, firstPage, secondPage } = await setupPages();

				expect(store.jobs).toEqual([...firstPage, ...secondPage]);
			});
		});

		describe("when a job is removed between two pages", () => {
			it("should load all pages again", async () => {
				const jobs = boardImportJobResponseFactory.buildList(4, { status: BoardImportJobStatus.FINISHED });
				const { store } = setup();
				boardImportApi.boardImportControllerGetJobs
					.mockResolvedValueOnce(mockApiResponse({ data: { data: jobs.slice(0, 2), total: 4, skip: 0, limit: 2 } }))
					.mockResolvedValueOnce(mockApiResponse({ data: { data: [jobs[3]], total: 3, skip: 2, limit: 2 } }))
					.mockResolvedValueOnce(mockApiResponse({ data: { data: [jobs[0], jobs[2]], total: 3, skip: 0, limit: 2 } }))
					.mockResolvedValueOnce(mockApiResponse({ data: { data: [jobs[3]], total: 3, skip: 2, limit: 2 } }));

				store.watchTarget(targetType, targetId);
				await vi.advanceTimersByTimeAsync(0);

				expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(4);
				expect(store.jobs).toEqual([jobs[0], jobs[2], jobs[3]]);
			});
		});

		it("should not load the jobs again when no job is waiting or running", async () => {
			await setupWatchedTarget([boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED })]);

			await vi.advanceTimersByTimeAsync(10000);

			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
			expect(vi.getTimerCount()).toBe(0);
		});

		it.each([BoardImportJobStatus.WAITING, BoardImportJobStatus.RUNNING])(
			"should load the jobs again while a job has the status %s",
			async (status) => {
				await setupWatchedTarget([boardImportJobResponseFactory.build({ status })]);

				await vi.advanceTimersByTimeAsync(4000);

				expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(3);
			}
		);

		it("should set the error and continue when a request fails while a job is running", async () => {
			const { store } = await setupWatchedTarget([
				boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }),
			]);
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));

			await vi.advanceTimersByTimeAsync(2000);

			expect(store.hasFetchError).toBe(true);

			await vi.advanceTimersByTimeAsync(2000);

			expect(store.hasFetchError).toBe(false);
		});

		it("should wait longer after each failed request in a row", async () => {
			await setupFailingPoll(new Error("failed"));

			await vi.advanceTimersByTimeAsync(2000);
			await vi.advanceTimersByTimeAsync(2000);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);

			await vi.advanceTimersByTimeAsync(2000);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);

			await vi.advanceTimersByTimeAsync(2000);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(3);
		});

		it("should use the normal interval again after a request succeeds", async () => {
			const jobs = [boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING })];
			await setupWatchedTarget(jobs);
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));
			await vi.advanceTimersByTimeAsync(8000);
			boardImportApi.boardImportControllerGetJobs.mockClear();

			await vi.advanceTimersByTimeAsync(4000);

			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);
		});

		it.each([403, 404])("should set the error and stop when the server rejects with %s", async (status) => {
			const { store } = await setupFailingPoll(axiosErrorFactory.build({ response: { status } }));

			await vi.advanceTimersByTimeAsync(60000);

			expect(store.hasFetchError).toBe(true);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
		});

		it.each([401, 408, 429])("should try again when the server rejects with %s", async (status) => {
			await setupFailingPoll(axiosErrorFactory.build({ response: { status } }));

			await vi.advanceTimersByTimeAsync(4000);

			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);
		});

		it("should try again when the first request fails", async () => {
			const runningJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			const { store } = setup([runningJob]);
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));
			store.watchTarget(targetType, targetId);
			await vi.advanceTimersByTimeAsync(0);

			await vi.advanceTimersByTimeAsync(2000);

			expect(store.jobs).toEqual([runningJob]);
		});

		it("should remove the jobs of the target before", async () => {
			const { store } = await setupWatchedTarget([boardImportJobResponseFactory.build()]);
			const response = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(response.promise);

			store.watchTarget(BoardImportTargetType.COURSE, "course-id");

			expect(store.jobs).toEqual([]);
		});

		it("should ignore a response for the target before", async () => {
			const { store } = setup();
			const oldResponse = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(oldResponse.promise);
			store.watchTarget(targetType, targetId);

			store.watchTarget(BoardImportTargetType.COURSE, "course-id");
			oldResponse.resolve(mockJobsResponse([boardImportJobResponseFactory.build()]));
			await vi.advanceTimersByTimeAsync(0);

			expect(store.jobs).toEqual([]);
		});

		it("should send the next request only after the response", async () => {
			const { store } = setup();
			const slowResponse = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(slowResponse.promise);
			store.watchTarget(targetType, targetId);

			await vi.advanceTimersByTimeAsync(10000);

			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
		});
	});

	describe("unwatchTarget", () => {
		it("should remove the jobs and stop loading them", async () => {
			const { store } = await setupWatchedTarget([boardImportJobResponseFactory.build()]);

			store.unwatchTarget();
			await vi.advanceTimersByTimeAsync(10000);

			expect(store.jobs).toEqual([]);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
			expect(vi.getTimerCount()).toBe(0);
		});
	});

	describe("addJob", () => {
		it("should add the job as the first job and load the jobs again", async () => {
			const oldJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED });
			const { store } = await setupWatchedTarget([oldJob]);
			const response = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(response.promise);
			const job = boardImportJobResponseFactory.build();

			store.addJob(job, targetType, targetId);

			expect(store.jobs).toEqual([job, oldJob]);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);
		});

		it("should load the jobs at once and with the normal interval after failed requests", async () => {
			const { store } = await setupFailingPoll(new Error("failed"));
			await vi.advanceTimersByTimeAsync(16000);
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			boardImportApi.boardImportControllerGetJobs.mockClear();
			boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse([job]));

			store.addJob(job, targetType, targetId);
			await vi.advanceTimersByTimeAsync(2000);

			expect(store.hasFetchError).toBe(false);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(2);
		});

		it("should keep the job when a response from before does not contain it", async () => {
			const { store } = setup();
			const oldResponse = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(oldResponse.promise);
			store.watchTarget(targetType, targetId);
			const job = boardImportJobResponseFactory.build();
			boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse([job]));

			store.addJob(job, targetType, targetId);
			oldResponse.resolve(mockJobsResponse([]));
			await vi.advanceTimersByTimeAsync(0);

			expect(store.jobs).toEqual([job]);
		});

		it("should send one request at a time when the responses are slow", async () => {
			const runningJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			const { store } = await setupWatchedTarget([runningJob]);
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.WAITING });
			const polledJobs = [{ ...job, status: BoardImportJobStatus.RUNNING }, runningJob];
			boardImportApi.boardImportControllerGetJobs.mockImplementation(async () => {
				await new Promise((resolve) => setTimeout(resolve, 3000));

				return mockJobsResponse(polledJobs);
			});
			await vi.advanceTimersByTimeAsync(2500);
			boardImportApi.boardImportControllerGetJobs.mockClear();

			store.addJob(job, targetType, targetId);
			await vi.advanceTimersByTimeAsync(19000);

			expect(store.jobs).toEqual(polledJobs);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(4);
		});

		it("should keep the job that a poll has already loaded", async () => {
			const polledJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			const { store } = await setupWatchedTarget([polledJob]);
			const startedJob = { ...polledJob, status: BoardImportJobStatus.WAITING };

			store.addJob(startedJob, targetType, targetId);

			expect(store.jobs).toEqual([polledJob]);
		});

		it("should not end the job again when the start response arrives after the end", async () => {
			const runningJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			const finishedJob = { ...runningJob, status: BoardImportJobStatus.FINISHED };
			const { store, onJobsEnded } = await setupWatchedTarget([runningJob]);
			boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse([finishedJob]));
			await vi.advanceTimersByTimeAsync(2000);

			store.addJob({ ...runningJob, status: BoardImportJobStatus.WAITING }, targetType, targetId);
			await vi.advanceTimersByTimeAsync(10000);

			expect(store.jobs).toEqual([finishedJob]);
			expect(onJobsEnded).toHaveBeenCalledTimes(1);
		});

		it("should not add the job of another target", async () => {
			const { store } = await setupWatchedTarget();

			store.addJob(boardImportJobResponseFactory.build(), BoardImportTargetType.COURSE, "course-id");
			await vi.advanceTimersByTimeAsync(10000);

			expect(store.jobs).toEqual([]);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
		});

		it("should not add the job or load jobs when no target is watched", async () => {
			const { store } = setup();

			store.addJob(boardImportJobResponseFactory.build(), targetType, targetId);
			await vi.advanceTimersByTimeAsync(10000);

			expect(store.jobs).toEqual([]);
			expect(boardImportApi.boardImportControllerGetJobs).not.toHaveBeenCalled();
			expect(vi.getTimerCount()).toBe(0);
		});
	});

	describe("openJobs, tileJobs and tileBoardIds", () => {
		it("should have a tile for the jobs that are waiting, running or failed, and hide their boards", async () => {
			const waitingJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.WAITING });
			const runningJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.RUNNING,
				boardId: "running-board-id",
			});
			const finishedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "finished-board-id",
			});

			const failedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FAILED,
				boardId: "failed-board-id",
			});

			const { store } = await setupWatchedTarget([waitingJob, runningJob, finishedJob, failedJob]);

			expect(store.openJobs).toEqual([waitingJob, runningJob]);
			expect(store.tileJobs).toEqual([waitingJob, runningJob, failedJob]);
			expect(store.tileBoardIds).toEqual(["running-board-id", "failed-board-id"]);
		});

		it("should keep the same boards when a poll gives the same boards", async () => {
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, boardId: "board-id" });
			const { store } = await setupWatchedTarget([job]);
			const tileBoardIds = store.tileBoardIds;
			boardImportApi.boardImportControllerGetJobs.mockImplementation(async () => mockJobsResponse([{ ...job }]));

			await vi.advanceTimersByTimeAsync(2000);

			expect(store.tileBoardIds).toBe(tileBoardIds);
		});
	});

	describe("hideJob", () => {
		const setupFailedJob = async () => {
			const failedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FAILED,
				boardId: "failed-board-id",
			});
			const otherJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED });
			const result = await setupWatchedTarget([failedJob, otherJob]);

			return { ...result, failedJob, otherJob };
		};

		it("should hide the job in the server", async () => {
			const { store, failedJob } = await setupFailedJob();
			boardImportApi.boardImportControllerHideJob.mockResolvedValue(mockApiResponse({ data: undefined }));

			await store.hideJob(failedJob.id);

			expect(boardImportApi.boardImportControllerHideJob).toHaveBeenCalledWith(failedJob.id);
		});

		it("should remove the job, so that its tile goes and its board shows", async () => {
			const { store, failedJob, otherJob } = await setupFailedJob();
			boardImportApi.boardImportControllerHideJob.mockResolvedValue(mockApiResponse({ data: undefined }));

			await store.hideJob(failedJob.id);

			expect(store.tileJobs).toEqual([otherJob]);
			expect(store.tileBoardIds).toEqual([]);
		});

		it("should continue to load the jobs when a request is pending", async () => {
			const runningJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
			const failedJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED });
			const { store } = await setupWatchedTarget([runningJob, failedJob]);
			const pendingResponse = Promise.withResolvers<ReturnType<typeof mockJobsResponse>>();
			boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(pendingResponse.promise);
			await vi.advanceTimersByTimeAsync(2000);
			boardImportApi.boardImportControllerHideJob.mockResolvedValue(mockApiResponse({ data: undefined }));

			await store.hideJob(failedJob.id);
			pendingResponse.resolve(mockJobsResponse([runningJob, failedJob]));
			boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse([runningJob]));
			boardImportApi.boardImportControllerGetJobs.mockClear();
			await vi.advanceTimersByTimeAsync(2000);

			expect(store.jobs).toEqual([runningJob]);
			expect(boardImportApi.boardImportControllerGetJobs).toHaveBeenCalledTimes(1);
		});

		it("should keep the job and pass the error when the server rejects", async () => {
			const { store, failedJob, otherJob } = await setupFailedJob();
			boardImportApi.boardImportControllerHideJob.mockRejectedValue(new Error("rejected"));

			await expect(store.hideJob(failedJob.id)).rejects.toThrow("rejected");

			expect(store.tileJobs).toEqual([failedJob, otherJob]);
		});
	});

	describe("showFailureDetails and closeFailureDetails", () => {
		it("should set and remove the job whose details show", () => {
			const { store } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED });

			store.showFailureDetails(job);
			expect(store.failureDetailsJob).toEqual(job);

			store.closeFailureDetails();
			expect(store.failureDetailsJob).toBeUndefined();
		});

		it("should remove the job whose details show when the target changes", () => {
			const { store } = setup();
			store.showFailureDetails(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED }));

			store.watchTarget(targetType, "other-room-id");

			expect(store.failureDetailsJob).toBeUndefined();
		});
	});

	describe("startNewImport", () => {
		it("should close the details and give the job to the listeners", () => {
			const { store } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED });
			const onNewImportRequested = vi.fn();
			store.onNewImportRequested(onNewImportRequested);
			store.showFailureDetails(job);

			store.startNewImport(job);

			expect(store.failureDetailsJob).toBeUndefined();
			expect(onNewImportRequested).toHaveBeenCalledWith(job);
		});
	});

	describe("reportBoardIds", () => {
		it("should give the boards of the finished jobs", async () => {
			const finishedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "board",
			});
			const failedJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, boardId: "failed" });
			const { store } = await setupWatchedTarget([finishedJob, failedJob]);

			expect(store.reportBoardIds).toEqual(["board"]);
		});
	});

	describe("incompleteBoardIds", () => {
		it("should give the boards of the finished jobs with missing content of a card", async () => {
			const incompleteJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "incomplete",
				notes: [{ type: BoardImportNoteType.ELEMENT_LEFT_OUT }],
			});
			const adjustedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "adjusted",
				notes: [
					{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
					{ type: BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT },
				],
			});
			const failedJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FAILED,
				boardId: "failed",
				notes: [{ type: BoardImportNoteType.ELEMENT_LEFT_OUT }],
			});
			const { store } = await setupWatchedTarget([incompleteJob, adjustedJob, failedJob]);

			expect(store.incompleteBoardIds).toEqual(["incomplete"]);
		});

		it("should use only the newest finished job of a board", async () => {
			const newestJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "board",
				notes: [],
			});
			const olderJob = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "board",
				notes: [{ type: BoardImportNoteType.ELEMENT_LEFT_OUT }],
			});
			const { store } = await setupWatchedTarget([newestJob, olderJob]);

			expect(store.incompleteBoardIds).toEqual([]);
		});
	});

	describe("showReportOfBoard", () => {
		it("should show the report of the newest finished job of the board", async () => {
			const [newestJob, olderJob] = boardImportJobResponseFactory.buildList(2, {
				status: BoardImportJobStatus.FINISHED,
				boardId: "board",
			});
			const { store } = await setupWatchedTarget([newestJob, olderJob]);

			store.showReportOfBoard("board");

			expect(store.reportJob).toEqual(newestJob);
		});

		it("should show no report for a board without a finished job", async () => {
			const failedJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, boardId: "failed" });
			const { store } = await setupWatchedTarget([failedJob]);

			store.showReportOfBoard("failed");

			expect(store.reportJob).toBeUndefined();
		});
	});

	describe("showReport and closeReport", () => {
		it("should set and remove the job whose report shows", () => {
			const { store } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED });

			store.showReport(job);
			expect(store.reportJob).toEqual(job);

			store.closeReport();
			expect(store.reportJob).toBeUndefined();
		});

		it("should remove the job whose report shows when the target changes", () => {
			const { store } = setup();
			store.showReport(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED }));

			store.watchTarget(targetType, "other-room-id");

			expect(store.reportJob).toBeUndefined();
		});
	});

	describe("onJobsEnded", () => {
		it.each([BoardImportJobStatus.FINISHED, BoardImportJobStatus.FAILED])(
			"should call the listener once when a running job gets the status %s",
			async (status) => {
				const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING });
				const { onJobsEnded } = await setupWatchedTarget([job]);
				const endedJob = { ...job, status };
				boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse([endedJob]));

				await vi.advanceTimersByTimeAsync(10000);

				expect(onJobsEnded).toHaveBeenCalledTimes(1);
				expect(onJobsEnded).toHaveBeenCalledWith([endedJob]);
			}
		);

		it("should call the listener once with all jobs that ended in the same response", async () => {
			const jobs = boardImportJobResponseFactory.buildList(2, { status: BoardImportJobStatus.RUNNING });
			const { onJobsEnded } = await setupWatchedTarget(jobs);
			const endedJobs = jobs.map((job) => ({ ...job, status: BoardImportJobStatus.FINISHED }));
			boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse(endedJobs));

			await vi.advanceTimersByTimeAsync(2000);

			expect(onJobsEnded).toHaveBeenCalledTimes(1);
			expect(onJobsEnded).toHaveBeenCalledWith(endedJobs);
		});

		it("should not call the listener for a job that had ended before the page loaded it", async () => {
			const { onJobsEnded } = await setupWatchedTarget([
				boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED }),
			]);

			expect(onJobsEnded).not.toHaveBeenCalled();
		});

		it("should not call the listener while the job is running", async () => {
			const { onJobsEnded } = await setupWatchedTarget([
				boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }),
			]);

			await vi.advanceTimersByTimeAsync(4000);

			expect(onJobsEnded).not.toHaveBeenCalled();
		});
	});
});

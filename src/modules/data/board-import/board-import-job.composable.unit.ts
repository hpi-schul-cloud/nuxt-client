import { useBoardImportJob } from "./board-import-job.composable";
import { useBoardImportJobsStore } from "./board-import-jobs.store";
import { initializeAxios } from "@/utils/api";
import {
	axiosErrorFactory,
	boardImportJobResponseFactory,
	mockApi,
	mockApiResponse,
	mockAxiosInstance,
	mountComposable,
} from "@@/tests/test-utils";
import * as boardImportApiModule from "@api-board-import";
import { BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { createPinia, setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("useBoardImportJob", () => {
	let boardImportApi: Mocked<boardImportApiModule.BoardImportApiInterface>;

	const link = "https://example.com/board";
	const targetType = BoardImportTargetType.ROOM;
	const targetId = "room-id";
	const startedJob = boardImportJobResponseFactory.build();

	const mockJobResponse = () => mockApiResponse({ data: startedJob });
	const mockJobsResponse = (status: BoardImportJobStatus) =>
		mockApiResponse({ data: { data: [{ ...startedJob, status }], total: 1, skip: 0, limit: 20 } });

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

	const setup = () => {
		boardImportApi.boardImportControllerStartImport.mockResolvedValue(mockJobResponse());
		boardImportApi.boardImportControllerGetJobs.mockResolvedValue(mockJobsResponse(BoardImportJobStatus.RUNNING));
		const boardImportJobsStore = useBoardImportJobsStore();

		return { ...mountComposable(() => useBoardImportJob()), boardImportJobsStore };
	};

	// The jobs of the page stay empty until the page gets a job from startImport.
	const setupPageWithoutJobs = () => {
		const result = setup();
		boardImportApi.boardImportControllerGetJobs.mockReturnValueOnce(
			Promise.withResolvers<ReturnType<typeof mockJobsResponse>>().promise
		);
		result.boardImportJobsStore.watchTarget(targetType, targetId);

		return result;
	};

	describe("startImport", () => {
		it("should send the link and the target", async () => {
			const { startImport } = setup();

			await startImport(link, targetType, targetId);

			expect(boardImportApi.boardImportControllerStartImport).toHaveBeenCalledWith({ link, targetType, targetId });
		});

		it("should set the job", async () => {
			const { startImport, job } = setup();

			await startImport(link, targetType, targetId);

			expect(job.value).toEqual(startedJob);
		});

		it("should add the job to the jobs of the page", async () => {
			const { startImport, boardImportJobsStore } = setupPageWithoutJobs();

			await startImport(link, targetType, targetId);

			expect(boardImportJobsStore.jobs).toEqual([startedJob]);
		});

		it("should not add the job when the page shows another target", async () => {
			const { startImport, boardImportJobsStore } = setupPageWithoutJobs();

			await startImport(link, targetType, "other-room-id");

			expect(boardImportJobsStore.jobs).toEqual([]);
		});

		it("should set the error and no job when the request fails", async () => {
			const { startImport, job, hasError, boardImportJobsStore } = setup();
			boardImportApi.boardImportControllerStartImport.mockRejectedValue(new Error("failed"));

			await startImport(link, targetType, targetId);

			expect(hasError.value).toBe(true);
			expect(job.value).toBeUndefined();
			expect(boardImportJobsStore.jobs).toEqual([]);
		});
	});

	describe("startFileImport", () => {
		it("should send the source type, the content and the target", async () => {
			const { startFileImport } = setup();
			const sourceType = "edumaps";
			const content = '{"title":"Board"}';

			await startFileImport(sourceType, content, targetType, targetId);

			expect(boardImportApi.boardImportControllerStartImport).toHaveBeenCalledWith({
				sourceType,
				content,
				targetType,
				targetId,
			});
		});
	});

	describe("error messages", () => {
		const rejectWithPayload = (data: unknown) => {
			const error = axiosErrorFactory.build();
			if (error.response) error.response.data = data;
			boardImportApi.boardImportControllerStartImport.mockRejectedValue(error);
		};

		it("should give the title and the message of the backend error", async () => {
			const { startImport, errorMessages } = setup();
			rejectWithPayload({ code: 403, type: "FORBIDDEN", title: "Forbidden", message: "Feature disabled" });

			await startImport(link, targetType, targetId);

			expect(errorMessages.value).toEqual(["Forbidden: Feature disabled"]);
		});

		it("should give the type of the backend error", async () => {
			const { startImport, errorType } = setup();
			const type = "BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON";
			rejectWithPayload({ code: 400, type, title: "Not JSON", message: "The file is not a JSON file." });

			await startImport(link, targetType, targetId);

			expect(errorType.value).toBe(type);
		});

		it("should give no type when the payload has none", async () => {
			const { startImport, errorType } = setup();
			rejectWithPayload({ title: "Forbidden", message: "Feature disabled" });

			await startImport(link, targetType, targetId);

			expect(errorType.value).toBeUndefined();
		});

		it("should give the validation errors of the backend", async () => {
			const { startImport, errorMessages } = setup();
			rejectWithPayload({
				title: "API Validation Error",
				message: "API validation failed, see validationErrors for details",
				validationErrors: [{ field: ["link"], errors: ["link must be a URL address"] }],
			});

			await startImport(link, targetType, targetId);

			expect(errorMessages.value).toEqual([
				"API Validation Error: API validation failed, see validationErrors for details",
				"link: link must be a URL address",
			]);
		});

		it.each([
			["a string", "Bad Gateway"],
			["an object without message", { foo: "bar" }],
			["nothing", undefined],
		])("should give no messages when the payload is %s", async (_name, payload) => {
			const { startImport, errorMessages, hasError } = setup();
			rejectWithPayload(payload);

			await startImport(link, targetType, targetId);

			expect(hasError.value).toBe(true);
			expect(errorMessages.value).toEqual([]);
		});

		it("should give no messages when the error is not a response error", async () => {
			const { startImport, errorMessages } = setup();
			boardImportApi.boardImportControllerStartImport.mockRejectedValue(new Error("failed"));

			await startImport(link, targetType, targetId);

			expect(errorMessages.value).toEqual([]);
		});

		it("should clear the messages on the next start", async () => {
			const { startImport, errorMessages, errorType } = setup();
			rejectWithPayload({ type: "FORBIDDEN", title: "Forbidden", message: "Feature disabled" });
			await startImport(link, targetType, targetId);
			boardImportApi.boardImportControllerStartImport.mockResolvedValue(mockJobResponse());

			await startImport(link, targetType, targetId);

			expect(errorMessages.value).toEqual([]);
			expect(errorType.value).toBeUndefined();
		});
	});

	describe("when the page watches the jobs of the target", () => {
		const setupWatchedTarget = async () => {
			const result = setup();
			boardImportApi.boardImportControllerGetJobs.mockResolvedValueOnce(
				mockApiResponse({ data: { data: [], total: 0, skip: 0, limit: 20 } })
			);
			result.boardImportJobsStore.watchTarget(targetType, targetId);
			await vi.advanceTimersByTimeAsync(0);

			return result;
		};

		it("should update the job from the jobs of the page", async () => {
			const { startImport, job } = await setupWatchedTarget();
			await startImport(link, targetType, targetId);

			await vi.advanceTimersByTimeAsync(0);

			expect(job.value?.status).toBe(BoardImportJobStatus.RUNNING);
		});

		it("should set the error while the jobs of the page cannot be read", async () => {
			const { startImport, hasError } = await setupWatchedTarget();
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));
			await startImport(link, targetType, targetId);

			await vi.advanceTimersByTimeAsync(0);

			expect(hasError.value).toBe(true);
		});

		it("should not set the error for the jobs of the page before a job was started", async () => {
			const { hasError, boardImportJobsStore } = setup();
			boardImportApi.boardImportControllerGetJobs.mockRejectedValueOnce(new Error("failed"));

			boardImportJobsStore.watchTarget(targetType, targetId);
			await vi.advanceTimersByTimeAsync(0);

			expect(hasError.value).toBe(false);
		});
	});

	describe("reset", () => {
		it("should clear the job and keep it in the jobs of the page", async () => {
			const { startImport, reset, job, boardImportJobsStore } = setupPageWithoutJobs();
			await startImport(link, targetType, targetId);

			reset();

			expect(job.value).toBeUndefined();
			expect(boardImportJobsStore.jobs).toEqual([startedJob]);
		});

		it("should not show a job that starts after the reset, but add it to the jobs of the page", async () => {
			const { startImport, reset, job, isStarting, boardImportJobsStore } = setupPageWithoutJobs();
			const startResponse = Promise.withResolvers<ReturnType<typeof mockJobResponse>>();
			boardImportApi.boardImportControllerStartImport.mockReturnValueOnce(startResponse.promise);

			const importPromise = startImport(link, targetType, targetId);
			reset();
			startResponse.resolve(mockJobResponse());
			await importPromise;

			expect(job.value).toBeUndefined();
			expect(isStarting.value).toBe(false);
			expect(boardImportJobsStore.jobs).toEqual([startedJob]);
		});
	});

	describe("when the component is unmounted during the start", () => {
		it("should add the job to the jobs of the page", async () => {
			const { startImport, wrapper, boardImportJobsStore } = setupPageWithoutJobs();
			const startResponse = Promise.withResolvers<ReturnType<typeof mockJobResponse>>();
			boardImportApi.boardImportControllerStartImport.mockReturnValueOnce(startResponse.promise);

			const importPromise = startImport(link, targetType, targetId);
			wrapper.unmount();
			startResponse.resolve(mockJobResponse());
			await importPromise;

			expect(boardImportJobsStore.jobs).toEqual([startedJob]);
		});
	});
});

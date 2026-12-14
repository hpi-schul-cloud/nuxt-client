import { useBoardImportSourceCheck } from "./board-import-source-check.composable";
import { initializeAxios } from "@/utils/api";
import { axiosErrorFactory, mockApi, mockApiResponse, mockAxiosInstance, mountComposable } from "@@/tests/test-utils";
import * as boardImportApiModule from "@api-board-import";
import { BoardImportSourceCheckResponse, BoardImportSourceCheckStatus } from "@api-board-import";
import { AxiosResponse } from "axios";
import { Mocked } from "vitest";

describe("useBoardImportSourceCheck", () => {
	let boardImportApi: Mocked<boardImportApiModule.BoardImportApiInterface>;

	const link = "https://example.com/board";
	const readableResponse: BoardImportSourceCheckResponse = {
		sourceType: "padlet",
		status: BoardImportSourceCheckStatus.READABLE,
		board: { title: "Board", sectionCount: 2, cardCount: 5 },
	};

	beforeEach(() => {
		initializeAxios(mockAxiosInstance());

		boardImportApi = mockApi<boardImportApiModule.BoardImportApiInterface>();
		vi.spyOn(boardImportApiModule, "BoardImportApiFactory").mockReturnValue(boardImportApi);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const setup = () => mountComposable(() => useBoardImportSourceCheck());

	const rejectWith = (status: number, data?: unknown) => {
		const error = axiosErrorFactory.build();
		if (error.response) {
			error.response.status = status;
			error.response.data = data;
		}
		boardImportApi.boardImportSourceCheckControllerCheckSource.mockRejectedValue(error);
	};

	describe("checkLink", () => {
		it("should send the link", async () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockResolvedValue(
				mockApiResponse({ data: readableResponse })
			);
			const { checkLink } = setup();

			await checkLink(link);

			expect(boardImportApi.boardImportSourceCheckControllerCheckSource).toHaveBeenCalledWith(
				{ link },
				{ timeout: 30000, signal: expect.any(AbortSignal) }
			);
		});

		it("should set the result and clear isChecking on a 200 answer", async () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockResolvedValue(
				mockApiResponse({ data: readableResponse })
			);
			const { checkLink, result, isChecking, errorType, isNotChecked } = setup();

			const promise = checkLink(link);
			expect(isChecking.value).toBe(true);
			await promise;

			expect(result.value).toEqual(readableResponse);
			expect(isChecking.value).toBe(false);
			expect(errorType.value).toBeUndefined();
			expect(isNotChecked.value).toBe(false);
		});

		it("should set isNotChecked on the status NOT_CHECKED", async () => {
			const response = { sourceType: "padlet", status: BoardImportSourceCheckStatus.NOT_CHECKED };
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockResolvedValue(mockApiResponse({ data: response }));
			const { checkLink, result, isNotChecked } = setup();

			await checkLink(link);

			expect(isNotChecked.value).toBe(true);
			expect(result.value).toEqual(response);
		});

		it("should set errorType on a 400 answer with a type", async () => {
			rejectWith(400, { code: 400, type: "BOARD_IMPORT_LINK_INVALID" });
			const { checkLink, errorType, isNotChecked, result, isChecking } = setup();

			await checkLink(link);

			expect(errorType.value).toBe("BOARD_IMPORT_LINK_INVALID");
			expect(isNotChecked.value).toBe(false);
			expect(result.value).toBeUndefined();
			expect(isChecking.value).toBe(false);
		});

		it("should set isNotChecked and no errorType when the limit of checks is reached", async () => {
			rejectWith(429, { code: 429, type: "BOARD_IMPORT_SOURCE_CHECK_LIMIT_REACHED" });
			const { checkLink, errorType, isNotChecked } = setup();

			await checkLink(link);

			expect(isNotChecked.value).toBe(true);
			expect(errorType.value).toBeUndefined();
		});

		it.each([
			["429", 429, { code: 429, message: "Too many requests" }],
			["500", 500, undefined],
		])("should set isNotChecked on a %s answer without a type", async (_name, status, data) => {
			rejectWith(status, data);
			const { checkLink, errorType, isNotChecked } = setup();

			await checkLink(link);

			expect(isNotChecked.value).toBe(true);
			expect(errorType.value).toBeUndefined();
		});

		it("should set isNotChecked on a network error", async () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockRejectedValue(new Error("Network Error"));
			const { checkLink, errorType, isNotChecked, isChecking } = setup();

			await checkLink(link);

			expect(isNotChecked.value).toBe(true);
			expect(errorType.value).toBeUndefined();
			expect(isChecking.value).toBe(false);
		});

		it("should clear the previous state on a new call", async () => {
			rejectWith(400, { code: 400, type: "BOARD_IMPORT_LINK_INVALID" });
			const { checkLink, errorType, isNotChecked } = setup();
			await checkLink(link);
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockRejectedValue(new Error("Network Error"));

			await checkLink(link);

			expect(errorType.value).toBeUndefined();
			expect(isNotChecked.value).toBe(true);
		});

		it("should keep the answer of the last call when the first answer arrives last", async () => {
			const first = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			const secondResponse = { ...readableResponse, sourceType: "taskcards" };
			boardImportApi.boardImportSourceCheckControllerCheckSource
				.mockReturnValueOnce(first.promise)
				.mockResolvedValueOnce(mockApiResponse({ data: secondResponse }));
			const { checkLink, result, isChecking } = setup();

			const firstCall = checkLink(link);
			await checkLink("https://example.com/other");
			first.resolve(mockApiResponse({ data: readableResponse }));
			await firstCall;

			expect(result.value).toEqual(secondResponse);
			expect(isChecking.value).toBe(false);
		});
	});

	describe("when an older call rejects after a newer call", () => {
		it("should keep the answer of the newer call", async () => {
			const first = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			boardImportApi.boardImportSourceCheckControllerCheckSource
				.mockReturnValueOnce(first.promise)
				.mockResolvedValueOnce(mockApiResponse({ data: readableResponse }));
			const { checkLink, result, isChecking, isNotChecked, errorType } = setup();

			const firstCall = checkLink(link);
			await checkLink("https://example.com/other");
			first.reject(new Error("Network Error"));
			await firstCall;

			expect(result.value).toEqual(readableResponse);
			expect(isChecking.value).toBe(false);
			expect(isNotChecked.value).toBe(false);
			expect(errorType.value).toBeUndefined();
		});

		it("should keep isChecking while the newer call runs", async () => {
			const first = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			const second = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			boardImportApi.boardImportSourceCheckControllerCheckSource
				.mockReturnValueOnce(first.promise)
				.mockReturnValueOnce(second.promise);
			const { checkLink, isChecking } = setup();

			const firstCall = checkLink(link);
			checkLink("https://example.com/other");
			first.reject(new Error("canceled"));
			await firstCall;

			expect(isChecking.value).toBe(true);
		});
	});

	describe("when the result of a running check is not necessary any longer", () => {
		const setupRunningCheck = () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockReturnValue(
				Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>().promise
			);
			const { checkLink, reset, wrapper } = setup();
			checkLink(link);
			const getSignal = (call: number) =>
				boardImportApi.boardImportSourceCheckControllerCheckSource.mock.calls[call][1]?.signal;

			return { checkLink, reset, wrapper, getSignal };
		};

		it("should not abort the request of the running check", () => {
			const { getSignal } = setupRunningCheck();

			expect(getSignal(0)?.aborted).toBe(false);
		});

		it("should abort the request on a new call, but not the new request", () => {
			const { checkLink, getSignal } = setupRunningCheck();

			checkLink("https://example.com/other");

			expect(getSignal(0)?.aborted).toBe(true);
			expect(getSignal(1)?.aborted).toBe(false);
		});

		it("should abort the request on reset", () => {
			const { reset, getSignal } = setupRunningCheck();

			reset();

			expect(getSignal(0)?.aborted).toBe(true);
		});

		it("should abort the request on unmount", () => {
			const { wrapper, getSignal } = setupRunningCheck();

			wrapper.unmount();

			expect(getSignal(0)?.aborted).toBe(true);
		});
	});

	describe("checkFile", () => {
		it("should send the source type and the content", async () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockResolvedValue(
				mockApiResponse({ data: readableResponse })
			);
			const { checkFile } = setup();

			await checkFile("edumaps", "content");

			expect(boardImportApi.boardImportSourceCheckControllerCheckSource).toHaveBeenCalledWith(
				{ sourceType: "edumaps", content: "content" },
				{ timeout: 30000, signal: expect.any(AbortSignal) }
			);
		});
	});

	describe("reset", () => {
		it("should ignore a late answer and clear isChecking", async () => {
			const pending = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockReturnValueOnce(pending.promise);
			const { checkLink, reset, result, isChecking, isNotChecked, errorType } = setup();

			const call = checkLink(link);
			reset();
			expect(isChecking.value).toBe(false);
			pending.resolve(mockApiResponse({ data: readableResponse }));
			await call;

			expect(result.value).toBeUndefined();
			expect(isChecking.value).toBe(false);
			expect(isNotChecked.value).toBe(false);
			expect(errorType.value).toBeUndefined();
		});

		it("should ignore a late rejection", async () => {
			const pending = Promise.withResolvers<AxiosResponse<BoardImportSourceCheckResponse>>();
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockReturnValueOnce(pending.promise);
			const { checkLink, reset, isNotChecked, errorType } = setup();

			const call = checkLink(link);
			reset();
			pending.reject(new Error("Network Error"));
			await call;

			expect(isNotChecked.value).toBe(false);
			expect(errorType.value).toBeUndefined();
		});

		it("should clear the state", async () => {
			boardImportApi.boardImportSourceCheckControllerCheckSource.mockResolvedValue(
				mockApiResponse({ data: readableResponse })
			);
			const { checkLink, reset, result } = setup();
			await checkLink(link);

			reset();

			expect(result.value).toBeUndefined();
		});
	});
});

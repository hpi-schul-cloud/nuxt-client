import { LINK_CHECK_DEBOUNCE_MS, useBoardImportInputCheck } from "./board-import-input-check.composable";
import { BoardImportSource } from "./board-import-source";
import { mockComposable, mountComposable } from "@@/tests/test-utils";
import { createTestingI18n } from "@@/tests/test-utils/setup";
import { BoardImportSourceCheckResponse, BoardImportSourceCheckStatus } from "@api-board-import";
import { BoardImportErrorType, useBoardImportSourceCheck } from "@data-board-import";
import { ref } from "vue";

vi.mock("@data-board-import", async (importOriginal) => ({
	...(await importOriginal<typeof import("@data-board-import")>()),
	useBoardImportSourceCheck: vi.fn(),
}));

describe("useBoardImportInputCheck", () => {
	const linkInput = "https://example.com/board";
	const board = { title: "Board title", sectionCount: 2, cardCount: 1 };

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
	});

	afterEach(() => {
		vi.clearAllMocks();
		vi.useRealTimers();
	});

	const setup = (options?: {
		source?: BoardImportSource;
		link?: string;
		fileContent?: string;
		enabledSources?: BoardImportSource[];
	}) => {
		const result = ref<BoardImportSourceCheckResponse>();
		const isRequestRunning = ref(false);
		const errorType = ref<string>();
		const isNotChecked = ref(false);
		const sourceCheck = mockComposable(useBoardImportSourceCheck, {
			result,
			isChecking: isRequestRunning,
			errorType,
			isNotChecked,
		});
		vi.mocked(useBoardImportSourceCheck).mockReturnValue(sourceCheck);

		const source = ref(options?.source ?? BoardImportSource.TASKCARDS);
		const link = ref(options?.link ?? "");
		const fileContent = ref(options?.fileContent);
		const enabledSources = options?.enabledSources ?? Object.values(BoardImportSource);

		const inputCheck = mountComposable(
			() =>
				useBoardImportInputCheck({
					source,
					link,
					fileContent,
					isSourceEnabled: (value) => enabledSources.includes(value),
				}),
			{ global: { plugins: [createTestingI18n()] } }
		);

		const answer = (status: BoardImportSourceCheckStatus, sourceType: string = BoardImportSource.TASKCARDS): void => {
			result.value = {
				sourceType,
				status,
				board: status === BoardImportSourceCheckStatus.READABLE ? board : undefined,
			};
		};

		return {
			inputCheck,
			sourceCheck,
			source,
			link,
			fileContent,
			result,
			isRequestRunning,
			errorType,
			isNotChecked,
			answer,
		};
	};

	const setupCheckedLink = async (options?: { enabledSources?: BoardImportSource[] }) => {
		const context = setup({ link: linkInput, ...options });
		await context.inputCheck.checkInput();

		return context;
	};

	const setupCheckedFile = async () => {
		const context = setup({ source: BoardImportSource.EDUMAPS, fileContent: "{}" });
		await context.inputCheck.checkInput();

		return context;
	};

	describe("checkInput", () => {
		it("should check the link for a link source", async () => {
			const { sourceCheck } = await setupCheckedLink();

			expect(sourceCheck.checkLink).toHaveBeenCalledWith(linkInput);
			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
		});

		it("should check the content of the file for a file source", async () => {
			const { sourceCheck } = await setupCheckedFile();

			expect(sourceCheck.checkFile).toHaveBeenCalledWith(BoardImportSource.EDUMAPS, "{}");
			expect(sourceCheck.checkLink).not.toHaveBeenCalled();
		});

		it("should not check an empty link or a file without content", async () => {
			const { inputCheck, sourceCheck, source } = setup();

			await inputCheck.checkInput();
			source.value = BoardImportSource.EDUMAPS;
			await inputCheck.checkInput();

			expect(sourceCheck.checkLink).not.toHaveBeenCalled();
			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
		});

		it("should not check the same input of the same source two times", async () => {
			const { inputCheck, sourceCheck } = await setupCheckedLink();

			await inputCheck.checkInput();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});

		it("should check the same input again for another source and after clear", async () => {
			const { inputCheck, sourceCheck, source } = await setupCheckedLink();

			source.value = BoardImportSource.PADLET;
			await inputCheck.checkInput();
			inputCheck.clear();
			await inputCheck.checkInput();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(3);
			expect(sourceCheck.reset).toHaveBeenCalledTimes(1);
		});
	});

	describe("checkChangedLink", () => {
		it("should reset the check and be in the checking state until the check starts after the debounce time", async () => {
			const { inputCheck, sourceCheck } = setup({ link: linkInput });

			inputCheck.checkChangedLink();

			expect(sourceCheck.reset).toHaveBeenCalled();
			expect(inputCheck.isChecking.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(false);

			await vi.advanceTimersByTimeAsync(LINK_CHECK_DEBOUNCE_MS - 1);

			expect(sourceCheck.checkLink).not.toHaveBeenCalled();

			await vi.advanceTimersByTimeAsync(1);

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
			expect(inputCheck.isChecking.value).toBe(false);
		});

		it("should not be in the checking state for an empty link or for a file source", () => {
			const emptyLink = setup();
			const fileSource = setup({ source: BoardImportSource.EDUMAPS, link: linkInput });

			emptyLink.inputCheck.checkChangedLink();
			fileSource.inputCheck.checkChangedLink();

			expect(emptyLink.inputCheck.isChecking.value).toBe(false);
			expect(fileSource.inputCheck.isChecking.value).toBe(false);
		});
	});

	describe("when no check has an answer", () => {
		it("should not be passed", () => {
			const { inputCheck } = setup();

			expect(inputCheck.isPassed.value).toBe(false);
			expect(inputCheck.isSkipped.value).toBe(false);
			expect(inputCheck.previewBoard.value).toBeUndefined();
			expect(inputCheck.fieldError.value).toBeUndefined();
		});
	});

	describe("when the request of the check is running", () => {
		it("should be in the checking state and hide the answer before", async () => {
			const { inputCheck, isRequestRunning, answer } = await setupCheckedLink();
			answer(BoardImportSourceCheckStatus.READABLE);

			isRequestRunning.value = true;

			expect(inputCheck.isChecking.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(false);
			expect(inputCheck.previewBoard.value).toBeUndefined();
		});
	});

	describe("when the check found a readable board", () => {
		it("should be passed and give the board", async () => {
			const { inputCheck, answer } = await setupCheckedLink();

			answer(BoardImportSourceCheckStatus.READABLE);

			expect(inputCheck.isPassed.value).toBe(true);
			expect(inputCheck.isSkipped.value).toBe(false);
			expect(inputCheck.previewBoard.value).toEqual(board);
			expect(inputCheck.fieldError.value).toBeUndefined();
		});
	});

	describe.each([
		[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD, "feature-board-import.dialog.check.linkNotABoard"],
		[BoardImportSourceCheckStatus.BOARD_NOT_SHARED, "feature-board-import.dialog.check.boardNotShared"],
		[BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED, "feature-board-import.dialog.check.boardTypeNotSupported"],
	])("when the check found the status %s", (status, message) => {
		it("should give the error of the link field and not be passed", async () => {
			const { inputCheck, answer } = await setupCheckedLink();

			answer(status);

			expect(inputCheck.fieldError.value).toEqual({ field: "link", message });
			expect(inputCheck.isPassed.value).toBe(false);
			expect(inputCheck.isSkipped.value).toBe(false);
		});

		it("should be skipped for a file source, which does not show the link field", async () => {
			const { inputCheck, answer } = await setupCheckedFile();

			answer(status, BoardImportSource.EDUMAPS);

			expect(inputCheck.fieldError.value).toBeUndefined();
			expect(inputCheck.isSkipped.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(true);
		});
	});

	describe("when the answer requires a file", () => {
		it("should not be passed and not be skipped for a known source", async () => {
			const { inputCheck, answer } = await setupCheckedLink();

			answer(BoardImportSourceCheckStatus.FILE_REQUIRED, BoardImportSource.EDUMAPS);

			expect(inputCheck.isPassed.value).toBe(false);
			expect(inputCheck.isSkipped.value).toBe(false);
		});

		it("should be skipped for an unknown source", async () => {
			const { inputCheck, answer } = await setupCheckedLink();

			answer(BoardImportSourceCheckStatus.FILE_REQUIRED, "unknown-source");

			expect(inputCheck.isSkipped.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(true);
		});
	});

	describe("when the check did not finish", () => {
		it("should be skipped and passed", async () => {
			const { inputCheck, isNotChecked } = await setupCheckedLink();

			isNotChecked.value = true;

			expect(inputCheck.isSkipped.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(true);
		});
	});

	describe("when the check failed with an error type", () => {
		it("should be skipped for an error type without a text", async () => {
			const { inputCheck, errorType } = await setupCheckedLink();

			errorType.value = "FORBIDDEN";

			expect(inputCheck.fieldError.value).toBeUndefined();
			expect(inputCheck.isSkipped.value).toBe(true);
			expect(inputCheck.isPassed.value).toBe(true);
		});

		it("should give the error of the field of the error type and not be passed", async () => {
			const { inputCheck, errorType } = await setupCheckedLink();

			errorType.value = BoardImportErrorType.SOURCE_UNKNOWN;

			expect(inputCheck.fieldError.value).toEqual({
				field: "link",
				message: "feature-board-import.dialog.linkRejected.sourceUnknown",
			});
			expect(inputCheck.isPassed.value).toBe(false);
		});

		it("should give the error of a source that is off at the link field for a link", async () => {
			const { inputCheck, errorType } = await setupCheckedLink();

			errorType.value = BoardImportErrorType.SOURCE_DISABLED;

			expect(inputCheck.fieldError.value).toEqual({
				field: "link",
				message: "feature-board-import.dialog.linkRejected.sourceDisabled",
			});
		});

		it("should give the error of a source that is off at the source field for a file", async () => {
			const { inputCheck, errorType } = await setupCheckedFile();

			errorType.value = BoardImportErrorType.SOURCE_DISABLED;

			expect(inputCheck.fieldError.value).toEqual({
				field: "source",
				message: "feature-board-import.dialog.linkRejected.sourceDisabled",
			});
		});

		it("should give the error for an invalid link for a validation error of a link", async () => {
			const { inputCheck, errorType } = await setupCheckedLink();

			errorType.value = BoardImportErrorType.VALIDATION_ERROR;

			expect(inputCheck.fieldError.value).toEqual({
				field: "link",
				message: "feature-board-import.dialog.linkRejected.invalid",
			});
			expect(inputCheck.isSkipped.value).toBe(false);
		});

		it("should be skipped for a validation error of a file", async () => {
			const { inputCheck, errorType } = await setupCheckedFile();

			errorType.value = BoardImportErrorType.VALIDATION_ERROR;

			expect(inputCheck.fieldError.value).toBeUndefined();
			expect(inputCheck.isSkipped.value).toBe(true);
		});
	});

	describe("isLinkSourceDisabled", () => {
		it("should be true when the answer for a link has a source that is off", async () => {
			const { inputCheck, answer } = await setupCheckedLink({ enabledSources: [BoardImportSource.TASKCARDS] });

			answer(BoardImportSourceCheckStatus.READABLE, BoardImportSource.PADLET);

			expect(inputCheck.isLinkSourceDisabled.value).toBe(true);
		});

		it("should be false when the source of the answer is on", async () => {
			const { inputCheck, answer } = await setupCheckedLink();

			answer(BoardImportSourceCheckStatus.READABLE, BoardImportSource.PADLET);

			expect(inputCheck.isLinkSourceDisabled.value).toBe(false);
		});
	});

	describe("checkAgainWhenNotShared", () => {
		it("should check the same link again when the board is not shared", async () => {
			const { inputCheck, sourceCheck, answer } = await setupCheckedLink();
			answer(BoardImportSourceCheckStatus.BOARD_NOT_SHARED);

			inputCheck.checkAgainWhenNotShared();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(2);
			expect(sourceCheck.checkLink).toHaveBeenLastCalledWith(linkInput);
		});

		it("should not check again for another status", async () => {
			const { inputCheck, sourceCheck, answer } = await setupCheckedLink();
			answer(BoardImportSourceCheckStatus.LINK_NOT_A_BOARD);

			inputCheck.checkAgainWhenNotShared();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});

		it("should not check again while a request is running", async () => {
			const { inputCheck, sourceCheck, answer, isRequestRunning } = await setupCheckedLink();
			answer(BoardImportSourceCheckStatus.BOARD_NOT_SHARED);
			isRequestRunning.value = true;

			inputCheck.checkAgainWhenNotShared();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});
	});
});

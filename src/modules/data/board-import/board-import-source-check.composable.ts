import { getBackendErrorType } from "./board-import-backend-error";
import { $axios } from "@/utils/api";
import {
	BoardImportApiFactory,
	BoardImportSourceCheckResponse,
	BoardImportSourceCheckStatus,
	BoardImportSourceInputBodyParams,
} from "@api-board-import";
import { tryOnScopeDispose } from "@vueuse/core";
import { ref } from "vue";

// The check must not leave the dialog in the checking state for ever.
const CHECK_TIMEOUT_MS = 30000;

const CHECK_LIMIT_REACHED_ERROR_TYPE = "BOARD_IMPORT_SOURCE_CHECK_LIMIT_REACHED";

export const useBoardImportSourceCheck = () => {
	const boardImportApi = BoardImportApiFactory(undefined, "/v3", $axios);

	const result = ref<BoardImportSourceCheckResponse>();
	const isChecking = ref(false);
	const errorType = ref<string>();
	const isNotChecked = ref(false);

	// A newer call, reset() or unmount aborts the request of the running check. Its response must not change the
	// state, and the API limits the checks of a user that run at the same time.
	let runningCheck: AbortController | undefined;

	const abortRunningCheck = (): void => {
		runningCheck?.abort();
		runningCheck = undefined;
	};

	const clearState = (): void => {
		result.value = undefined;
		errorType.value = undefined;
		isNotChecked.value = false;
	};

	const check = async (params: BoardImportSourceInputBodyParams): Promise<void> => {
		abortRunningCheck();
		runningCheck = new AbortController();
		const { signal } = runningCheck;
		clearState();
		isChecking.value = true;

		try {
			const response = await boardImportApi.boardImportSourceCheckControllerCheckSource(params, {
				timeout: CHECK_TIMEOUT_MS,
				signal,
			});
			if (signal.aborted) return;

			result.value = response.data;
			isNotChecked.value = response.data.status === BoardImportSourceCheckStatus.NOT_CHECKED;
		} catch (error) {
			if (signal.aborted) return;

			const type = getBackendErrorType(error);
			isNotChecked.value = type === undefined || type === CHECK_LIMIT_REACHED_ERROR_TYPE;
			errorType.value = isNotChecked.value ? undefined : type;
		} finally {
			if (!signal.aborted) {
				isChecking.value = false;
			}
		}
	};

	const checkLink = (link: string): Promise<void> => check({ link });

	const checkFile = (sourceType: string, content: string): Promise<void> => check({ sourceType, content });

	const reset = (): void => {
		abortRunningCheck();
		clearState();
		isChecking.value = false;
	};

	tryOnScopeDispose(abortRunningCheck);

	return { result, isChecking, errorType, isNotChecked, checkLink, checkFile, reset };
};

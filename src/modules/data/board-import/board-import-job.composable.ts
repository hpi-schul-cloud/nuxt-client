import { getBackendErrorMessages, getBackendErrorType } from "./board-import-backend-error";
import { useBoardImportJobsStore } from "./board-import-jobs.store";
import { $axios } from "@/utils/api";
import {
	BoardImportApiFactory,
	BoardImportJobResponse,
	BoardImportTargetType,
	CreateBoardImportJobBodyParams,
} from "@api-board-import";
import { logger } from "@util-logger";
import { tryOnScopeDispose } from "@vueuse/core";
import { computed, ref } from "vue";

export const useBoardImportJob = () => {
	const boardImportApi = BoardImportApiFactory(undefined, "/v3", $axios);
	const boardImportJobsStore = useBoardImportJobsStore();

	const startedJob = ref<BoardImportJobResponse>();
	const job = computed(() => {
		const startedJobId = startedJob.value?.id;

		return boardImportJobsStore.jobs.find((item) => item.id === startedJobId) ?? startedJob.value;
	});
	const hasStartError = ref(false);
	const hasError = computed(() => hasStartError.value || (!!startedJob.value && boardImportJobsStore.hasFetchError));
	const errorMessages = ref<string[]>([]);
	const errorType = ref<string>();
	const isStarting = ref(false);

	// A response that arrives after reset() or unmount must not change the state.
	let generation = 0;
	const isOutdated = (requestGeneration: number): boolean => requestGeneration !== generation;

	const clearError = (): void => {
		hasStartError.value = false;
		errorMessages.value = [];
		errorType.value = undefined;
	};

	const startJob = async (params: CreateBoardImportJobBodyParams): Promise<void> => {
		clearError();
		isStarting.value = true;

		const requestGeneration = generation;
		try {
			const response = await boardImportApi.boardImportControllerStartImport(params);
			// The job runs also when nothing shows it here, so the page must get it in each case.
			boardImportJobsStore.addJob(response.data, params.targetType, params.targetId);
			if (isOutdated(requestGeneration)) return;

			startedJob.value = response.data;
		} catch (error) {
			logger.error(error);
			if (isOutdated(requestGeneration)) return;

			hasStartError.value = true;
			errorMessages.value = getBackendErrorMessages(error);
			errorType.value = getBackendErrorType(error);
		} finally {
			if (!isOutdated(requestGeneration)) {
				isStarting.value = false;
			}
		}
	};

	const startImport = (link: string, targetType: BoardImportTargetType, targetId: string): Promise<void> =>
		startJob({ link, targetType, targetId });

	const startFileImport = (
		sourceType: string,
		content: string,
		targetType: BoardImportTargetType,
		targetId: string
	): Promise<void> => startJob({ sourceType, content, targetType, targetId });

	const reset = (): void => {
		generation++;
		startedJob.value = undefined;
		isStarting.value = false;
		clearError();
	};

	tryOnScopeDispose(() => {
		generation++;
	});

	return { job, hasError, errorMessages, errorType, isStarting, startImport, startFileImport, reset };
};

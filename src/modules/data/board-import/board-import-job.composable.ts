import { useBoardImportJobsStore } from "./board-import-jobs.store";
import { $axios } from "@/utils/api";
import {
	BoardImportApiFactory,
	BoardImportJobResponse,
	BoardImportTargetType,
	CreateBoardImportJobBodyParams,
} from "@api-board-import";
import { isObject, tryOnScopeDispose } from "@vueuse/core";
import { isAxiosError } from "axios";
import { computed, ref } from "vue";

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

const getBackendErrorType = (error: unknown): string | undefined => {
	const payload: unknown = isAxiosError(error) ? error.response?.data : undefined;
	if (!isObject(payload)) return undefined;

	const { type } = payload as Record<string, unknown>;

	return typeof type === "string" && type ? type : undefined;
};

const getBackendErrorMessages = (error: unknown): string[] => {
	const payload: unknown = isAxiosError(error) ? error.response?.data : undefined;
	if (!isObject(payload)) return [];

	const { title, message, validationErrors } = payload as Record<string, unknown>;
	const messages: string[] = [];

	if (typeof message === "string" && message) {
		messages.push(typeof title === "string" && title ? `${title}: ${message}` : message);
	}

	if (Array.isArray(validationErrors)) {
		for (const detail of validationErrors) {
			if (isObject(detail) && "field" in detail && "errors" in detail) {
				const { field, errors } = detail;
				if (isStringArray(field) && isStringArray(errors)) {
					messages.push(`${field.join(".")}: ${errors.join(", ")}`);
				}
			}
		}
	}

	return messages;
};

// Starts one import job. The status of the started job comes from the jobs of the page.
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
			boardImportJobsStore.addJob(response.data);
			if (isOutdated(requestGeneration)) return;

			startedJob.value = response.data;
		} catch (error) {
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

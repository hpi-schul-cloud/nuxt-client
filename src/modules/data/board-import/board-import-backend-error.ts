import { isObject } from "@vueuse/core";
import { isAxiosError } from "axios";

// The error types of the server that the client handles.
export const BoardImportErrorType = {
	VALIDATION_ERROR: "API_VALIDATION_ERROR",
	EDUMAPS_FILE_NOT_JSON: "BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON",
	EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED: "BOARD_IMPORT_EDUMAPS_FORMAT_VERSION_NOT_SUPPORTED",
	EDUMAPS_MAP_TITLE_MISSING: "BOARD_IMPORT_EDUMAPS_MAP_TITLE_MISSING",
	FILE_TOO_LARGE: "BOARD_IMPORT_FILE_TOO_LARGE",
	JOB_LIMIT_REACHED: "BOARD_IMPORT_JOB_LIMIT_REACHED",
	LINK_INVALID: "BOARD_IMPORT_LINK_INVALID",
	SOURCE_CHECK_LIMIT_REACHED: "BOARD_IMPORT_SOURCE_CHECK_LIMIT_REACHED",
	SOURCE_DISABLED: "BOARD_IMPORT_SOURCE_DISABLED",
	SOURCE_UNKNOWN: "BOARD_IMPORT_SOURCE_UNKNOWN",
} as const;

const isStringArray = (value: unknown): value is string[] =>
	Array.isArray(value) && value.every((item) => typeof item === "string");

const getPayload = (error: unknown): Record<string, unknown> | undefined => {
	const payload: unknown = isAxiosError(error) ? error.response?.data : undefined;

	return isObject(payload) ? (payload as Record<string, unknown>) : undefined;
};

const isNonEmptyString = (value: unknown): value is string => typeof value === "string" && value !== "";

export const getBackendErrorType = (error: unknown): string | undefined => {
	const type = getPayload(error)?.type;

	return isNonEmptyString(type) ? type : undefined;
};

const getValidationErrorMessage = (detail: unknown): string | undefined => {
	if (!isObject(detail) || !("field" in detail) || !("errors" in detail)) {
		return undefined;
	}

	const { field, errors } = detail;
	const validationErrorMessage =
		isStringArray(field) && isStringArray(errors) ? `${field.join(".")}: ${errors.join(", ")}` : undefined;

	return validationErrorMessage;
};

export const getBackendErrorMessages = (error: unknown): string[] => {
	const { title, message, validationErrors } = getPayload(error) ?? {};
	const messages: string[] = [];

	if (isNonEmptyString(message)) {
		messages.push(isNonEmptyString(title) ? `${title}: ${message}` : message);
	}

	if (Array.isArray(validationErrors)) {
		for (const detail of validationErrors) {
			const validationErrorMessage = getValidationErrorMessage(detail);
			if (validationErrorMessage !== undefined) {
				messages.push(validationErrorMessage);
			}
		}
	}

	return messages;
};

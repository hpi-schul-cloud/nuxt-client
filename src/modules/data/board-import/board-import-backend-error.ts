import { isObject } from "@vueuse/core";
import { isAxiosError } from "axios";

export const getBackendErrorType = (error: unknown): string | undefined => {
	const payload: unknown = isAxiosError(error) ? error.response?.data : undefined;
	if (!isObject(payload)) return undefined;

	const { type } = payload as Record<string, unknown>;

	return typeof type === "string" && type ? type : undefined;
};

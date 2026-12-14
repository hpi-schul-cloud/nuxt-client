import { ConsentType, ConsentVersion } from "./types";
import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";

type PublishedConsentVersion = Omit<ConsentVersion, "consentData"> & {
	consentData?: ConsentVersion["consentData"];
};

type ConsentVersionLookup = {
	success: boolean;
	consentVersion: PublishedConsentVersion | null;
};

export const useConsentDocument = () => {
	const { execute, status } = useSafeAxiosTask();

	// Same lookup as the legacy client: the latest version of the school, falling back to the instance-wide version.
	const fetchLatestConsentVersion = async (
		consentType: ConsentType,
		schoolId?: string
	): Promise<ConsentVersionLookup> => {
		const params = {
			...(schoolId ? { schoolId } : {}),
			consentTypes: [consentType],
			$populate: "consentData",
			$limit: 1,
			$sort: { publishedAt: -1 },
		};

		const { result, success } = await execute(() => $axios.get("/v1/consentVersions", { params }));

		return { success, consentVersion: result?.data?.data?.[0] ?? null };
	};

	return {
		status,
		fetchLatestConsentVersion,
	};
};

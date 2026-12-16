import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import { ConsentApiFactory, ConsentDocumentResponse, ConsentType } from "@api-server";

type ConsentDocumentLookup = {
	success: boolean;
	document: ConsentDocumentResponse | null;
};

export const useConsentDocument = () => {
	const { execute, status } = useSafeAxiosTask();
	const consentApi = ConsentApiFactory(undefined, "/v3", $axios);

	// the server decides between the document of the school and the instance-wide one
	const fetchLatestDocument = async (consentType: ConsentType, schoolId?: string): Promise<ConsentDocumentLookup> => {
		const { result, success } = await execute(() =>
			consentApi.consentDocumentControllerGetLatestDocument(consentType, schoolId)
		);

		return { success, document: result?.data.document ?? null };
	};

	return {
		status,
		fetchLatestDocument,
	};
};

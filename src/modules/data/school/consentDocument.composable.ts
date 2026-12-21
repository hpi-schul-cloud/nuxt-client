import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import { ConsentApiAxiosParamCreator, ConsentApiFactory, ConsentDocumentResponse, ConsentType } from "@api-server";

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

	// the browser opens this url in its pdf viewer (inline), which also offers the download
	const getDocumentFileUrl = async (consentVersionId: string, fileName: string): Promise<string> => {
		const { url } = await ConsentApiAxiosParamCreator().consentDocumentControllerGetDocumentFile(
			consentVersionId,
			fileName
		);

		return `/api/v3${url}`;
	};

	return {
		status,
		fetchLatestDocument,
		getDocumentFileUrl,
	};
};

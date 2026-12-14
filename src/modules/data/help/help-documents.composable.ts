import { useSafeAxiosTask } from "@/composables/async-tasks.composable";
import { useI18nGlobal } from "@/plugins/i18n";
import { $axios } from "@/utils/api";
import { HelpApiFactory, HelpDocumentSectionResponse } from "@api-server";
import { ref } from "vue";

export const useHelpDocuments = () => {
	const { t } = useI18nGlobal();
	const helpApi = HelpApiFactory(undefined, "/v3", $axios);
	const { execute, loadingState } = useSafeAxiosTask();

	const sections = ref<HelpDocumentSectionResponse[]>([]);

	const fetchHelpDocuments = async (): Promise<void> => {
		const { result, success } = await execute(() => helpApi.helpDocumentsControllerGetHelpDocuments(), t("error.load"));

		sections.value = success && result ? result.data.data : [];
	};

	return { sections, loadingState, fetchHelpDocuments };
};

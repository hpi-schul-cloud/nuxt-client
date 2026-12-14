import axios from "axios";
import { ref } from "vue";

export const CONFLUENCE_BASE_URL = "https://docs.dbildungscloud.de";

export type ConfluenceSearchResult = {
	id: string;
	title: string;
	shortDescription: string;
};

type ConfluenceSearchResponse = {
	results: { id: number | string; title: string; bodyTextHighlights?: string }[];
};

const truncate = (text: string, length: number): string => {
	if (text.length <= length) {
		return text;
	}
	const subString = text.substring(0, length - 1);

	return `${subString.substring(0, subString.lastIndexOf(" "))}...`;
};

export const useConfluenceSearch = () => {
	const results = ref<ConfluenceSearchResult[]>([]);
	const isSearching = ref(false);
	const hasSearched = ref(false);

	const search = async (query: string): Promise<void> => {
		if (!query) {
			results.value = [];
			hasSearched.value = false;
			return;
		}

		isSearching.value = true;
		try {
			const response = await axios.get<ConfluenceSearchResponse>(`${CONFLUENCE_BASE_URL}/rest/searchv3/1.0/search`, {
				params: { queryString: query, where: "SCDOK", type: "page", pageSize: 10, highlight: false },
			});
			results.value = response.data.results.map((result) => ({
				id: String(result.id),
				title: result.title,
				shortDescription: truncate(result.bodyTextHighlights ?? "", 100),
			}));
		} catch {
			// same as legacy: a failing search shows no results
			results.value = [];
		} finally {
			isSearching.value = false;
			hasSearched.value = true;
		}
	};

	return { results, isSearching, hasSearched, search };
};

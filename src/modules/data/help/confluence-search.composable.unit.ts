import { CONFLUENCE_BASE_URL, useConfluenceSearch } from "./confluence-search.composable";
import axios from "axios";

describe("useConfluenceSearch", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("search", () => {
		it("should call the confluence search api and map the results", async () => {
			const getSpy = vi.spyOn(axios, "get").mockResolvedValue({
				data: {
					results: [
						{ id: 123, title: "Räume", bodyTextHighlights: "short text" },
						{ id: 456, title: "Kurse", bodyTextHighlights: `${"word ".repeat(30)}end` },
					],
				},
			});
			const { results, hasSearched, search } = useConfluenceSearch();

			await search("raum");

			expect(getSpy).toHaveBeenCalledWith(`${CONFLUENCE_BASE_URL}/rest/searchv3/1.0/search`, {
				params: { queryString: "raum", where: "SCDOK", type: "page", pageSize: 10, highlight: false },
			});
			expect(results.value[0]).toEqual({ id: "123", title: "Räume", shortDescription: "short text" });
			expect(results.value[1].shortDescription.endsWith("...")).toBe(true);
			expect(results.value[1].shortDescription.length).toBeLessThanOrEqual(103);
			expect(hasSearched.value).toBe(true);
		});

		it("should clear the results for an empty query without calling the api", async () => {
			const getSpy = vi.spyOn(axios, "get");
			const { results, hasSearched, search } = useConfluenceSearch();

			await search("");

			expect(getSpy).not.toHaveBeenCalled();
			expect(results.value).toEqual([]);
			expect(hasSearched.value).toBe(false);
		});

		it("should show no results when the search fails", async () => {
			vi.spyOn(axios, "get").mockRejectedValue(new Error("network"));
			const { results, isSearching, search } = useConfluenceSearch();

			await search("raum");

			expect(results.value).toEqual([]);
			expect(isSearching.value).toBe(false);
		});
	});
});

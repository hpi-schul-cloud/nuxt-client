export type HelpArticle = {
	id: string;
	title: string;
	parentId: string | null;
	content: string;
	text: string;
};

export type HelpContent = {
	rootId: string;
	featuredIds: string[];
	articles: HelpArticle[];
};

let helpContentRequest: Promise<HelpContent> | undefined;

export const loadHelpContent = (): Promise<HelpContent> => {
	if (!helpContentRequest) {
		helpContentRequest = fetch("/help/articles.json")
			.then((response) => {
				if (!response.ok) {
					throw new Error("Help content could not be loaded");
				}
				return response.json() as Promise<HelpContent>;
			})
			.catch((error: unknown) => {
				helpContentRequest = undefined;
				throw error;
			});
	}
	return helpContentRequest;
};

export const articlePath = (articleId: string): string => `/help/articles/${articleId}`;

export const childrenOf = (articles: HelpArticle[], parentId: string): HelpArticle[] =>
	articles.filter((article) => article.parentId === parentId);

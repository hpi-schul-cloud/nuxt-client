import { BoardImportJobResponse, BoardImportProgressResponse } from "@api-board-import";

// A job without a plan, or with a plan without cards, has no steps, so it has no progress to show.
export const getBoardImportProgress = (job?: BoardImportJobResponse): BoardImportProgressResponse | undefined => {
	const progress = job?.progress;
	if (!progress || progress.total === 0) return undefined;

	return progress;
};

export const getBoardImportProgressPercent = (job?: BoardImportJobResponse): number | undefined => {
	const progress = getBoardImportProgress(job);
	if (!progress) return undefined;

	return Math.round((progress.imported / progress.total) * 100);
};

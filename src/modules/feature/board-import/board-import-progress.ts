import { BoardImportJobResponse } from "@api-board-import";

// A job without a plan, or with a plan without sections, has no steps, so a progress bar has no value to show.
export const getBoardImportProgressPercent = (job?: BoardImportJobResponse): number | undefined => {
	const progress = job?.progress;
	if (!progress || progress.total === 0) return undefined;

	return Math.round((progress.imported / progress.total) * 100);
};

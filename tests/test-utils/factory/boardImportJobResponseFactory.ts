import { BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { Factory } from "fishery";

export const boardImportJobResponseFactory = Factory.define<BoardImportJobResponse>(({ sequence }) => ({
	id: `board-import-job-${sequence}`,
	status: BoardImportJobStatus.WAITING,
	sourceType: "taskcards",
	createdAt: new Date().toISOString(),
	expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
	notes: [],
}));

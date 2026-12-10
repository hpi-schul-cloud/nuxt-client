import { getBoardImportProgressPercent } from "./board-import-progress";
import { boardImportJobResponseFactory } from "@@/tests/test-utils";

describe("getBoardImportProgressPercent", () => {
	it("should give the rounded part of the steps that the import has done", () => {
		const job = boardImportJobResponseFactory.build({ progress: { total: 3, imported: 1 } });

		expect(getBoardImportProgressPercent(job)).toBe(33);
	});

	it("should give no value for a job without progress", () => {
		expect(getBoardImportProgressPercent(boardImportJobResponseFactory.build())).toBeUndefined();
	});

	it("should give no value for a progress without steps", () => {
		const job = boardImportJobResponseFactory.build({ progress: { total: 0, imported: 0 } });

		expect(getBoardImportProgressPercent(job)).toBeUndefined();
	});

	it("should give no value without a job", () => {
		expect(getBoardImportProgressPercent(undefined)).toBeUndefined();
	});
});

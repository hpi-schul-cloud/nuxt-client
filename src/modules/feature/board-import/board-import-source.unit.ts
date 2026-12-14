import { BoardImportSource, isFileSource } from "./board-import-source";

describe("board-import-source", () => {
	describe("isFileSource", () => {
		it("should be true only for Edumaps", () => {
			const fileSources = Object.values(BoardImportSource).filter(isFileSource);

			expect(fileSources).toEqual([BoardImportSource.EDUMAPS]);
		});
	});
});

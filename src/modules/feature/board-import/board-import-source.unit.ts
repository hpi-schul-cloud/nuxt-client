import { BoardImportSource, isFileSource, parseBoardImportSource } from "./board-import-source";

describe("board-import-source", () => {
	describe("isFileSource", () => {
		it("should be true only for Edumaps", () => {
			const fileSources = Object.values(BoardImportSource).filter(isFileSource);

			expect(fileSources).toEqual([BoardImportSource.EDUMAPS]);
		});
	});

	describe("parseBoardImportSource", () => {
		it.each(Object.values(BoardImportSource))("should return the source for %s", (source) => {
			expect(parseBoardImportSource(source)).toBe(source);
		});

		it("should return undefined for an unknown value", () => {
			expect(parseBoardImportSource("unknown")).toBeUndefined();
		});
	});
});

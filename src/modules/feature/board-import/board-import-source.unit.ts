import { BoardImportSource, detectBoardImportSource, isFileSource } from "./board-import-source";

describe("board-import-source", () => {
	describe("detectBoardImportSource", () => {
		it.each([
			["https://www.taskcards.de/#/board/1?token=2", BoardImportSource.TASKCARDS],
			["https://taskcards.de/#/board/1", BoardImportSource.TASKCARDS],
			["https://nibis.taskcards.app/#/board/1", BoardImportSource.TASKCARDS],
			["https://padlet.com/user/board-1", BoardImportSource.PADLET],
			["https://school.padlet.org/user/board-1", BoardImportSource.PADLET],
			["https://www.edumaps.de/1/2/abc", BoardImportSource.EDUMAPS],
			["https://nds.edumaps.de/1/2/abc/def", BoardImportSource.EDUMAPS],
			["  HTTPS://WWW.PADLET.COM/user/board-1  ", BoardImportSource.PADLET],
			["padlet.com/user/board-1", BoardImportSource.PADLET],
			["https://padlet.com:8080/user/board-1", BoardImportSource.PADLET],
			["https://user:secret@padlet.com/user/board-1", BoardImportSource.PADLET],
		])("should detect the source of %s", (link, expectedSource) => {
			const source = detectBoardImportSource(link);

			expect(source).toBe(expectedSource);
		});

		it.each([
			[""],
			["   "],
			["https://example.com/board"],
			["https://notpadlet.com/user/board-1"],
			["https://padlet.com.example.com/user/board-1"],
			["https://example.com/?next=https://padlet.com/user/board-1"],
			["https://padlet.com@example.com/user/board-1"],
			["https://"],
		])("should detect no source for '%s'", (link) => {
			const source = detectBoardImportSource(link);

			expect(source).toBeUndefined();
		});
	});

	describe("isFileSource", () => {
		it("should be true only for Edumaps", () => {
			const fileSources = Object.values(BoardImportSource).filter(isFileSource);

			expect(fileSources).toEqual([BoardImportSource.EDUMAPS]);
		});
	});
});

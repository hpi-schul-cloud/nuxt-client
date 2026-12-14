export enum BoardImportSource {
	EDUMAPS = "edumaps",
	TASKCARDS = "taskcards",
	PADLET = "padlet",
}

export const BOARD_IMPORT_SOURCE_LABELS: Record<BoardImportSource, string> = {
	[BoardImportSource.EDUMAPS]: "Edumaps",
	[BoardImportSource.TASKCARDS]: "TaskCards",
	[BoardImportSource.PADLET]: "Padlet",
};

export const parseBoardImportSource = (value: string): BoardImportSource | undefined =>
	Object.values(BoardImportSource).find((source) => source === value);

export const isFileSource = (source: BoardImportSource): boolean => source === BoardImportSource.EDUMAPS;

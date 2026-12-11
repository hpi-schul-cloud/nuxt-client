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

// Must match the board hosts of the sources in the server. Subdomains are included.
const SOURCE_DOMAINS: Record<BoardImportSource, string[]> = {
	[BoardImportSource.EDUMAPS]: ["edumaps.de"],
	[BoardImportSource.TASKCARDS]: ["taskcards.de", "taskcards.app"],
	[BoardImportSource.PADLET]: ["padlet.com", "padlet.org"],
};

const HOST_PATTERN = /^(?:https?:\/\/)?(?:[^/?#@\s]*@)?([^/?#:@\s]+)/i;

export const isFileSource = (source: BoardImportSource): boolean => source === BoardImportSource.EDUMAPS;

export const detectBoardImportSource = (link: string): BoardImportSource | undefined => {
	const host = HOST_PATTERN.exec(link.trim())?.[1]?.toLowerCase();
	if (!host) return undefined;

	return Object.values(BoardImportSource).find((source) =>
		SOURCE_DOMAINS[source].some((domain) => host === domain || host.endsWith(`.${domain}`))
	);
};

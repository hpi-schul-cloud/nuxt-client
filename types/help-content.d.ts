declare module "virtual:help-content" {
	import type { HelpIndex } from "@data-help";
	/** je Sprache ein eigener Chunk */
	export const locales: Record<string, () => Promise<{ default: HelpIndex }>>;
	export const defaultLocale: string;
}

declare module "virtual:help-content" {
	import type { HelpIndex } from "@data-help";
	/** a separate chunk per language */
	export const locales: Record<string, () => Promise<{ default: HelpIndex }>>;
	export const defaultLocale: string;
}

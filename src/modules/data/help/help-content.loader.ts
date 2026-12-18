import type { HelpIndex } from "./types";

/**
 * Loads the index of a language (generated from content/help/** by the Vite plugin). If the language does not exist,
 * the German index is used; units without a translation are German there anyway.
 *
 * Each language, its search texts and each unit are separate chunks: the browser loads only what is shown,
 * and never another language along with it. If the content is later to come from a separate repository, only
 * this file changes (e.g. fetch("/help-content/<locale>/index.json")).
 */
export const loadHelpIndex = async (locale: string): Promise<HelpIndex> => {
	const { locales, defaultLocale } = await import("virtual:help-content");
	const load = locales[locale] ?? locales[defaultLocale];
	return (await load()).default;
};

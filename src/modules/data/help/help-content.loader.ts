import type { HelpIndex } from "./types";

/**
 * Lädt den Index einer Sprache (erzeugt aus content/help/** durch das Vite-Plugin). Gibt es die Sprache nicht,
 * kommt der deutsche Index; Einheiten ohne Übersetzung sind dort ohnehin deutsch.
 *
 * Jede Sprache, ihre Suchtexte und jede Einheit sind eigene Chunks: Der Browser lädt nur, was gezeigt wird,
 * und nie eine andere Sprache mit. Sollen die Inhalte später aus einem eigenen Repository kommen, ändert sich
 * nur diese Datei (z. B. fetch("/help-content/<sprache>/index.json")).
 */
export const loadHelpIndex = async (locale: string): Promise<HelpIndex> => {
	const { locales, defaultLocale } = await import("virtual:help-content");
	const load = locales[locale] ?? locales[defaultLocale];
	return (await load()).default;
};

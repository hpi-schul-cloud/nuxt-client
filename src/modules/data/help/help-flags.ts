import { useEnvStore } from "@data-env";
import { computed } from "vue";

/**
 * Schalter für die Teile des Hilfebereichs, die noch nicht für alle freigegeben sind.
 *
 *   FEATURE_HELP_CONTEXT_ENABLED  Kontexthilfe in der Oberfläche (Hilfepunkte, Seitenleiste, Hilfe zur Seite)
 *   FEATURE_HELP_TOUR_ENABLED     Rundgang (Tour) – noch nicht ausgearbeitet, nur der Platz dafür
 *
 * Quelle ist die Server-Konfiguration (/config/public), wie bei allen FEATURE_…-Flags. Solange der Server die
 * beiden Flags noch nicht kennt, lassen sie sich zum Testen und Vorführen im Browser einschalten:
 *   localStorage.setItem("svs.help.flags", "context,tour")   (wieder aus: removeItem)
 * oder beim Bauen über VITE_HELP_FLAGS=context,tour. Standard ist aus.
 *
 * Der Hilfebereich unter /help selbst hat kein Flag: Er ersetzt die bisherige Hilfe. Soll er unabhängig vom Release
 * freigeschaltet werden, ließe sich hier ein drittes Flag ergänzen (siehe docs/adr/0004).
 */
export const HELP_FLAGS = {
	context: "FEATURE_HELP_CONTEXT_ENABLED",
	tour: "FEATURE_HELP_TOUR_ENABLED",
} as const;
export type HelpFlag = keyof typeof HELP_FLAGS;

export const LOCAL_FLAGS_KEY = "svs.help.flags";

const localFlags = (): string[] => {
	const fromBuild = (import.meta.env.VITE_HELP_FLAGS as string | undefined) ?? "";
	let fromBrowser = "";
	try {
		fromBrowser = localStorage.getItem(LOCAL_FLAGS_KEY) ?? "";
	} catch {
		// kein Speicher (z. B. privater Modus): nur Server-Konfiguration
	}
	return `${fromBuild},${fromBrowser}`
		.split(",")
		.map((f) => f.trim())
		.filter(Boolean);
};

export const isHelpFlagOn = (flag: HelpFlag, env: Record<string, unknown>, local: string[] = localFlags()): boolean =>
	env[HELP_FLAGS[flag]] === true || local.includes(flag);

export const useHelpFlags = () => {
	const env = computed(() => useEnvStore().env as unknown as Record<string, unknown>);
	return {
		isContextHelpEnabled: computed(() => isHelpFlagOn("context", env.value)),
		isTourEnabled: computed(() => isHelpFlagOn("tour", env.value)),
	};
};

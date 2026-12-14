/**
 * Hilfe zu abschaltbaren Funktionen erscheint nur, wo die Funktion an ist (content/help/features.yml).
 */
export type HelpFeatureState = {
	/** Server-Konfiguration (useEnvStore().env): FEATURE_…-Flags */
	flags: Record<string, unknown>;
	/** Schul-Funktionen der eigenen Schule; undefined = unbekannt (nicht angemeldet) */
	schoolFeatures?: ReadonlySet<string>;
	/** Admins können Schul-Funktionen einschalten und sehen deren Hilfe deshalb immer */
	canEnableSchoolFeatures: boolean;
};

/**
 * true, wenn alle Bedingungen erfüllt sind:
 *   FEATURE_X               Flag ist an
 *   !FEATURE_X              Flag ist nicht an
 *   school:videoconference  Schul-Funktion ist an (unbekannte Schule oder Admin: sichtbar)
 */
export const isHelpAvailable = (requires: readonly string[] | undefined, state: HelpFeatureState): boolean =>
	(requires ?? []).every((requirement) => {
		if (requirement.startsWith("school:")) {
			if (!state.schoolFeatures || state.canEnableSchoolFeatures) return true;
			return state.schoolFeatures.has(requirement.slice("school:".length));
		}
		if (requirement.startsWith("!")) return state.flags[requirement.slice(1)] !== true;
		return state.flags[requirement] === true;
	});

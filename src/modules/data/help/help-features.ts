/**
 * Help for features that can be switched off only appears where the feature is on (content/help/features.yml).
 */
export type HelpFeatureState = {
	/** server configuration (useEnvStore().env): FEATURE_… flags */
	flags: Record<string, unknown>;
	/** school features of the user's own school; undefined = unknown (not logged in) */
	schoolFeatures?: ReadonlySet<string>;
	/** admins can switch on school features and therefore always see their help */
	canEnableSchoolFeatures: boolean;
};

/**
 * true if all conditions are met:
 *   FEATURE_X               flag is on
 *   !FEATURE_X              flag is not on
 *   school:videoconference  school feature is on (unknown school or admin: visible)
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

import { useEnvStore } from "@data-env";
import { computed } from "vue";

/**
 * Switches for the parts of the help center that are not yet released to everyone.
 *
 *   FEATURE_HELP_CONTEXT_ENABLED  Context help in the UI (help points, side panel, help for the current page)
 *   FEATURE_HELP_TOUR_ENABLED     Guided tour – not worked out yet, only the placeholder for it
 *
 * The source is the server configuration (/config/public), as for all FEATURE_… flags. As long as the server does
 * not know these two flags yet, they can be switched on in the browser for testing and demos:
 *   localStorage.setItem("svs.help.flags", "context,tour")   (off again: removeItem)
 * or at build time via VITE_HELP_FLAGS=context,tour. Default is off (exception in the prototype: PROTOTYPE_FLAGS).
 *
 * The help center under /help itself has no flag: it replaces the previous help. If it should be enabled
 * independently of the release, a third flag could be added here (see docs/adr/0004).
 */
export const HELP_FLAGS = {
	context: "FEATURE_HELP_CONTEXT_ENABLED",
	tour: "FEATURE_HELP_TOUR_ENABLED",
} as const;
export type HelpFlag = keyof typeof HELP_FLAGS;

export const LOCAL_FLAGS_KEY = "svs.help.flags";

/**
 * PROTOTYPE BRANCH ONLY (svsdev-676-hilfebereich): context help always on, so it is visible in the dev environments.
 * Set to [] before handing over to main – then the rule is again: off until the server delivers the flag.
 */
export const PROTOTYPE_FLAGS: readonly HelpFlag[] = ["context"];

const localFlags = (): string[] => {
	const fromBuild = (import.meta.env.VITE_HELP_FLAGS as string | undefined) ?? "";
	let fromBrowser = "";
	try {
		fromBrowser = localStorage.getItem(LOCAL_FLAGS_KEY) ?? "";
	} catch {
		// no storage (e.g. private mode): server configuration only
	}
	return `${PROTOTYPE_FLAGS.join(",")},${fromBuild},${fromBrowser}`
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

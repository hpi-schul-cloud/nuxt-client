import { useEnvStore } from "@data-env";
import { computed } from "vue";

/**
 * Switches for the parts of the help center that are not yet released to everyone.
 *
 *   FEATURE_HELP_TOUR_ENABLED     Guided tour – not worked out yet, only the placeholder for it
 *
 * The source is the server configuration (/config/public), as for all FEATURE_… flags. As long as the server does
 * not know the flag yet, it can be switched on in the browser for testing and demos:
 *   localStorage.setItem("svs.help.flags", "tour")   (off again: removeItem)
 * or at build time via VITE_HELP_FLAGS=tour. Default is off.
 *
 * Context help (help points in the UI, side panel) is not part of this branch; see docs/help-center.md.
 *
 * The help center under /help itself has no flag: it replaces the previous help. If it should be enabled
 * independently of the release, a third flag could be added here (see docs/adr/0004).
 */
export const HELP_FLAGS = {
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
		// no storage (e.g. private mode): server configuration only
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
		isTourEnabled: computed(() => isHelpFlagOn("tour", env.value)),
	};
};

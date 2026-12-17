import { useHelpFlags } from "@data-help";
import { computed } from "vue";

/**
 * Placeholder for the tour – not worked out yet.
 *
 * Considered, but deliberately without content: the tour will be specified separately. It is meant to build on
 * „Erste Schritte“ (subpage /help/first-steps) and is hidden behind FEATURE_HELP_TOUR_ENABLED. Until then
 * `HelpTourEntry` shows nothing, even if the flag is on.
 *
 * Planned approach (see docs/adr/0004): tours as content (content/help/touren/*.yml, steps with a context key
 * from kontexte.yml and a short text), started from the first steps or from a help point.
 */
export type HelpTour = { id: string; title: string };

/** known tours; empty until the tour is defined */
const TOURS: HelpTour[] = [];

export const useHelpTour = () => {
	const { isTourEnabled } = useHelpFlags();
	const tours = computed(() => (isTourEnabled.value ? TOURS : []));
	return { isTourEnabled, tours };
};

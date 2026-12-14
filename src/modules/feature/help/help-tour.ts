import { useHelpFlags } from "@data-help";
import { computed } from "vue";

/**
 * Platz für den Rundgang (Tour) – noch nicht ausgearbeitet.
 *
 * Mitgedacht, aber bewusst ohne Inhalt: Der Rundgang wird gesondert beschrieben. Er soll an die „Ersten Schritte“
 * anknüpfen (Unterseite /help/first-steps) und ist hinter FEATURE_HELP_TOUR_ENABLED versteckt. Bis dahin zeigt
 * `HelpTourEntry` nichts an, auch wenn das Flag an ist.
 *
 * Geplanter Weg (siehe docs/adr/0004): Touren als Inhalt (content/help/touren/*.yml, Schritte mit Kontext-Schlüssel
 * aus kontexte.yml und kurzem Text), gestartet von den Ersten Schritten oder einem Hilfepunkt.
 */
export type HelpTour = { id: string; title: string };

/** bekannte Touren; leer, bis der Rundgang definiert ist */
const TOURS: HelpTour[] = [];

export const useHelpTour = () => {
	const { isTourEnabled } = useHelpFlags();
	const tours = computed(() => (isTourEnabled.value ? TOURS : []));
	return { isTourEnabled, tours };
};

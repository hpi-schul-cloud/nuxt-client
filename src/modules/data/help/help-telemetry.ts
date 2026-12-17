import { readonly, ref } from "vue";

/**
 * Event contract of the help center (measurement concept, docs/help-center.md).
 *
 * Data-minimal: no person, account or school IDs; role and instance only as a category; free text only for
 * searches without results (so the editorial team finds gaps). The platform does not track today; the events
 * stay in the session until a target is connected via `setHelpTelemetrySink`.
 */
export type HelpSurface = "page" | "panel" | "dialog";

export type HelpTelemetryEvent =
	| { name: "help_search"; query_length: number; results: number; surface: HelpSurface }
	| { name: "help_search_no_result"; query: string; surface: HelpSurface }
	| { name: "help_search_result_click"; unit: string; rank: number; surface: HelpSurface }
	| { name: "help_unit_view"; unit: string; topic: string; surface: HelpSurface; lang: string }
	| { name: "help_contact_open"; from_unit: string | null }
	| { name: "help_contact_suggestion_click"; unit: string; type: "problem" | "wish" }
	| { name: "help_contact_sent"; type: "problem" | "wish"; success: boolean; attachments: number }
	| { name: "help_guide_answer"; guide: string; node: string; option: number }
	| { name: "help_guide_solved"; guide: string; solved: boolean }
	| { name: "help_context_open"; context: string; form: "fenster" | "seitenleiste" | "seite" }
	| { name: "help_audience_change"; audience: string };

export type HelpTelemetryRecord = HelpTelemetryEvent & {
	at: string;
	audience?: string;
	tenant?: string;
	locale?: string;
};

type Sink = (event: HelpTelemetryRecord) => void;

const MAX_EVENTS = 100;
const events = ref<HelpTelemetryRecord[]>([]);
let sink: Sink | undefined;

/** connects the events to the platform's tracking as soon as there is one */
export const setHelpTelemetrySink = (next: Sink | undefined) => {
	sink = next;
};

export const useHelpTelemetry = (
	context: () => { audience?: string; tenant?: string; locale?: string } = () => ({})
) => {
	const track = (event: HelpTelemetryEvent) => {
		const record: HelpTelemetryRecord = { ...event, ...context(), at: new Date().toISOString() };
		events.value = [...events.value.slice(-(MAX_EVENTS - 1)), record];
		sink?.(record);
	};
	return { track, events: readonly(events) };
};

/** for tests */
export const resetHelpTelemetry = () => {
	events.value = [];
	sink = undefined;
};

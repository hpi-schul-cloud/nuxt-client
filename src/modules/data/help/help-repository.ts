import type { HelpAudience, HelpIndex, HelpTopic, HelpUnit, HelpUnitType } from "./types";

/** order of the groups in a topic: first understand, then do, then look up and solve problems */
export const TYPE_ORDER: Record<HelpUnitType, number> = {
	einstieg: 0,
	erklaerung: 1,
	anleitung: 2,
	referenz: 3,
	problemloesung: 4,
};

/** Does the unit fit the selected audience? („alle“ always fits) */
export const fitsAudience = (unit: Pick<HelpUnit, "audience">, audience: HelpAudience | null | undefined): boolean =>
	!audience || audience === "alle" || unit.audience.includes("alle") || unit.audience.includes(audience);

/** Is the unit available in this instance? Without a known instance (development) everything is visible. */
export const isForTenant = (tenants: readonly string[], tenant: string | undefined): boolean =>
	!tenant || tenants.includes("all") || tenants.includes(tenant);

const byOrder = (a: HelpUnit, b: HelpUnit) => a.order - b.order || a.title.localeCompare(b.title, "de");

/** Which topic belongs "first" to a page of the app? (sorting of „Passend zu dieser Seite“) */
const PAGE_TOPIC: [RegExp, string][] = [
	[/^(login|registration|account)$/, "anmelden-und-konto"],
	[/^room|^rooms/, "raeume"],
	[/^boards|^collabora|^folder/, "bereiche-und-inhalte"],
	[/^tasks/, "aufgaben"],
	[/^video/, "videokonferenzen"],
	[/^media|^fwu|^files/, "dateien-und-medien"],
	[/^news|^calendar/, "neuigkeiten-und-termine"],
	[/^administration-migration|^user-login-migration/, "umstieg-und-migration"],
	[/^administration/, "schulverwaltung"],
];
const PANEL_TYPE_ORDER: Record<HelpUnitType, number> = {
	erklaerung: 0,
	anleitung: 1,
	problemloesung: 2,
	referenz: 3,
	einstieg: 4,
};

/**
 * Read access to the index of a language. Visible is what `isVisible` allows (instance and enabled features,
 * decided in the store). Pure functions without Vue – the pages and the context help use the same ones.
 */
export class HelpRepository {
	private readonly byId: Map<string, HelpUnit>;
	readonly units: HelpUnit[];
	readonly topics: HelpTopic[];

	constructor(
		readonly index: HelpIndex,
		private readonly isVisible: (unit: HelpUnit) => boolean = () => true,
		isTopicVisible: (topic: HelpTopic) => boolean = () => true
	) {
		this.topics = index.topics.filter(isTopicVisible);
		const topicIds = new Set(this.topics.map((t) => t.id));
		this.units = index.units.filter((u) => topicIds.has(u.topic) && isVisible(u));
		this.byId = new Map(this.units.map((u) => [u.id, u]));
	}

	unit(id: string): HelpUnit | undefined {
		return this.byId.get(id);
	}

	topic(id: string): HelpTopic | undefined {
		return this.topics.find((t) => t.id === id);
	}

	list(opts: { audience?: HelpAudience | null; topic?: string; type?: HelpUnitType } = {}): HelpUnit[] {
		return this.units
			.filter((u) => !opts.topic || u.topic === opts.topic)
			.filter((u) => !opts.type || u.type === opts.type)
			.filter((u) => fitsAudience(u, opts.audience))
			.sort(byOrder);
	}

	/** units of a topic, grouped by type (understanding, step by step, …) */
	grouped(topic: string, audience: HelpAudience | null): { type: HelpUnitType; units: HelpUnit[] }[] {
		const groups = new Map<HelpUnitType, HelpUnit[]>();
		for (const u of this.list({ topic, audience })) groups.set(u.type, [...(groups.get(u.type) ?? []), u]);
		return [...groups.entries()]
			.sort(([a], [b]) => TYPE_ORDER[a] - TYPE_ORDER[b])
			.map(([type, units]) => ({ type, units }));
	}

	/** „Passend zu dieser Seite“ (matching this page): units whose ui_contexts contain the route name */
	forPage(routeName: string, audience: HelpAudience | null = null): HelpUnit[] {
		const home = PAGE_TOPIC.find(([re]) => re.test(routeName))?.[1];
		const rank = (u: HelpUnit) =>
			(fitsAudience(u, audience) ? 0 : 100) +
			(u.topic === home ? 0 : 20) +
			PANEL_TYPE_ORDER[u.type] * 3 +
			Math.min(u.ui_contexts.length, 6); // specific units first
		return this.units
			.filter((u) => u.ui_contexts.includes(routeName))
			.sort((a, b) => rank(a) - rank(b) || byOrder(a, b));
	}

	related(unit: HelpUnit): HelpUnit[] {
		return unit.related.map((id) => this.unit(id)).filter((u): u is HelpUnit => !!u);
	}
}

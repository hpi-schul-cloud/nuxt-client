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

/**
 * Read access to the index of a language. Visible is what `isVisible` allows (instance and enabled features,
 * decided in the store). Pure functions without Vue.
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

	related(unit: HelpUnit): HelpUnit[] {
		return unit.related.map((id) => this.unit(id)).filter((u): u is HelpUnit => !!u);
	}
}

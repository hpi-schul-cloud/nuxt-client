/**
 * Contract between the content package (config/help-content, Vite plugin) and the UI.
 *
 * Tiered: the index of a language (HelpIndex) contains everything for lists, home page and context help, but no
 * full text and no HTML. Search texts come with the first search, the HTML of a unit only when it is opened.
 */
export const HELP_UNIT_TYPES = ["einstieg", "erklaerung", "anleitung", "referenz", "problemloesung"] as const;
export type HelpUnitType = (typeof HELP_UNIT_TYPES)[number];

export const HELP_AUDIENCES = ["alle", "lehrende", "lernende", "schulleitung", "admins"] as const;
export type HelpAudience = (typeof HELP_AUDIENCES)[number];

export const HELP_TENANTS = ["brb", "n21", "thr"] as const;
export type HelpTenant = (typeof HELP_TENANTS)[number];

export type HelpHeading = { level: number; text: string; id: string };

export type HelpUnit = {
	id: string;
	title: string;
	/** one sentence: shown in hits, lists and as „Was ist das?“ in the context help (`einheit#kurz`) */
	summary: string;
	keywords: string[];
	type: HelpUnitType;
	topic: string;
	audience: HelpAudience[];
	/** `all` or instances */
	tenants: string[];
	/** client route names on whose pages the unit is „passend zu dieser Seite“ (matching this page) */
	ui_contexts: string[];
	related: string[];
	order: number;
	status: "entwurf" | "geprueft";
	updated: string;
	steps_time?: string;
	/** prerequisites as inline HTML */
	prerequisites?: string[];
	/** sections (## / ###) with stable anchors */
	headings: HelpHeading[];
	/** marked short texts (`::: kurz name`) as HTML – for the small window of the context help */
	shorts: Record<string, string>;
	has_tenant_blocks: boolean;
	words: number;
	/** language of the text; if it differs from the UI language, it is the German version */
	lang: string;
	/** translation is older than the German original */
	stale?: boolean;
	/** conditions from features.yml (topic + unit) */
	requires?: string[];
	/** conditions per section */
	section_requires?: Record<string, string[]>;
};

export type HelpTopic = {
	id: string;
	title: string;
	description: string;
	teaser?: string;
	/** name of an icon from @mdi/js */
	icon: string;
	requires?: string[];
};

export type HelpGuideOption = { label: string; next?: string; units?: string[]; hint?: string };
export type HelpGuideNode = { question?: string; text?: string; options?: HelpGuideOption[] };
/** guided troubleshooter: decision tree whose leaves point to units */
export type HelpGuide = {
	id: string;
	title: string;
	summary: string;
	icon?: string;
	audience?: HelpAudience[];
	start: string;
	nodes: Record<string, HelpGuideNode>;
};

export type HelpTopicGroup = { id: string; title: string; description: string; topics: string[] };

export type HelpHome = {
	top_tasks: Partial<Record<HelpAudience, string[]>>;
	top_problems: string[];
	topic_groups: HelpTopicGroup[];
};

/** context point from kontexte.yml: target `einheit`, `einheit#anker` or `einheit#kurz` */
export type HelpContextEntry = { ref: string; form?: "fenster" | "seitenleiste" };

export type HelpSearchTexts = { texts: Record<string, string>; tenantTexts: Record<string, Record<string, string>> };

/** index of a language (virtual:help-content/<locale>) */
export type HelpIndex = {
	locale: string;
	topics: HelpTopic[];
	units: HelpUnit[];
	guides: HelpGuide[];
	home: HelpHome;
	ui_contexts: Record<string, { label: string; pseudo?: boolean }>;
	contexts: Record<string, HelpContextEntry>;
	loadSearchTexts: () => Promise<HelpSearchTexts>;
	loadUnitHtml: (id: string) => Promise<string | undefined>;
};

export type HelpSearchHit = {
	unit: HelpUnit;
	score: number;
	terms: string[];
	/** section whose heading contains a search term → the hit jumps directly there */
	section?: HelpHeading;
};

/** how the context help shows content */
export type HelpContextForm = "fenster" | "seitenleiste";

/** resolved context point */
export type HelpContextTarget = {
	key: string;
	unit: HelpUnit;
	/** section or short text; undefined = whole unit */
	anchor?: string;
	/** "summary" = short text from the front matter, "short" = ::: kurz block, "section" = section, "unit" = whole unit */
	kind: "summary" | "short" | "section" | "unit";
	/** fixed presentation from kontexte.yml */
	form?: HelpContextForm;
};

/**
 * Vertrag zwischen Inhaltspaket (config/help-content, Vite-Plugin) und Oberfläche.
 *
 * Gestuft: Der Index einer Sprache (HelpIndex) enthält alles für Listen, Startseite und Kontexthilfe, aber keinen
 * Volltext und kein HTML. Suchtexte kommen mit der ersten Suche, das HTML einer Einheit erst beim Öffnen.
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
	/** ein Satz: steht in Treffern, Listen und als „Was ist das?“ in der Kontexthilfe (`einheit#kurz`) */
	summary: string;
	keywords: string[];
	type: HelpUnitType;
	topic: string;
	audience: HelpAudience[];
	/** `all` oder Instanzen */
	tenants: string[];
	/** Routennamen des Clients, auf deren Seiten die Einheit „passend zu dieser Seite“ ist */
	ui_contexts: string[];
	related: string[];
	order: number;
	status: "entwurf" | "geprueft";
	updated: string;
	steps_time?: string;
	/** Voraussetzungen als Inline-HTML */
	prerequisites?: string[];
	/** Abschnitte (## / ###) mit stabilen Ankern */
	headings: HelpHeading[];
	/** markierte Kurztexte (`::: kurz name`) als HTML – für das kleine Fenster der Kontexthilfe */
	shorts: Record<string, string>;
	has_tenant_blocks: boolean;
	words: number;
	/** Sprache des Textes; weicht sie von der Oberflächensprache ab, ist es die deutsche Fassung */
	lang: string;
	/** Übersetzung ist älter als das deutsche Original */
	stale?: boolean;
	/** Bedingungen aus features.yml (Thema + Einheit) */
	requires?: string[];
	/** Bedingungen je Abschnitt */
	section_requires?: Record<string, string[]>;
};

export type HelpTopic = {
	id: string;
	title: string;
	description: string;
	teaser?: string;
	/** Name eines Icons aus @mdi/js */
	icon: string;
	requires?: string[];
};

export type HelpGuideOption = { label: string; next?: string; units?: string[]; hint?: string };
export type HelpGuideNode = { question?: string; text?: string; options?: HelpGuideOption[] };
/** Geführter Problemlöser: Entscheidungsbaum, dessen Blätter auf Einheiten zeigen */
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

/** Kontextpunkt aus kontexte.yml: Ziel `einheit`, `einheit#anker` oder `einheit#kurz` */
export type HelpContextEntry = { ref: string; form?: "fenster" | "seitenleiste" };

export type HelpSearchTexts = { texts: Record<string, string>; tenantTexts: Record<string, Record<string, string>> };

/** Index einer Sprache (virtual:help-content/<sprache>) */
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
	/** Abschnitt, dessen Überschrift einen Suchbegriff enthält → Treffer springt direkt dorthin */
	section?: HelpHeading;
};

/** Wie die Kontexthilfe einen Inhalt zeigt */
export type HelpContextForm = "fenster" | "seitenleiste";

/** Aufgelöster Kontextpunkt */
export type HelpContextTarget = {
	key: string;
	unit: HelpUnit;
	/** Abschnitt oder Kurztext; undefined = ganze Einheit */
	anchor?: string;
	/** "summary" = Kurztext aus dem Frontmatter, "short" = ::: kurz-Block, "section" = Abschnitt, "unit" = ganze Einheit */
	kind: "summary" | "short" | "section" | "unit";
	/** festgelegte Darstellung aus kontexte.yml */
	form?: HelpContextForm;
};

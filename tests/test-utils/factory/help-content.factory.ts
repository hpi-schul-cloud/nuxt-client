import { createHelpSearch, type HelpIndex, HelpRepository, type HelpSearchTexts, type HelpUnit } from "@data-help";

/** eine Einheit mit sinnvollen Vorgaben; nur Abweichungen angeben */
export const helpUnitFactory = (overrides: Partial<HelpUnit> & Pick<HelpUnit, "id">): HelpUnit => ({
	title: overrides.id,
	summary: `Kurztext zu ${overrides.id}.`,
	keywords: [],
	type: "anleitung",
	topic: "raeume",
	audience: ["lehrende"],
	tenants: ["all"],
	ui_contexts: [],
	related: [],
	order: 100,
	status: "entwurf",
	updated: "2026-12-09",
	headings: [],
	shorts: {},
	has_tenant_blocks: false,
	words: 80,
	lang: "de",
	...overrides,
});

const units: HelpUnit[] = [
	helpUnitFactory({
		id: "was-ist-ein-raum",
		title: "Was ist ein Raum?",
		type: "erklaerung",
		audience: ["lehrende", "lernende"],
		ui_contexts: ["rooms"],
		shorts: { "was-ist": "<p>Ein <strong>Raum</strong> ist ein flexibles Arbeitsumfeld.</p>" },
		order: 10,
	}),
	helpUnitFactory({
		id: "raum-erstellen",
		title: "Einen Raum erstellen",
		keywords: ["Raum anlegen", "Kurs erstellen"],
		ui_contexts: ["rooms"],
		related: ["was-ist-ein-raum"],
		order: 40,
	}),
	helpUnitFactory({
		id: "raumrollen-und-rechte",
		title: "Raumberechtigungen",
		type: "referenz",
		headings: [{ level: 2, text: "Besitzen", id: "besitzen" }],
		ui_contexts: ["room-members"],
		section_requires: { besitzen: ["FEATURE_ROOM_SHARE"] },
	}),
	helpUnitFactory({ id: "nur-thueringen", title: "Nur Thüringen", tenants: ["thr"] }),
	helpUnitFactory({ id: "raum-kopieren", title: "Raum kopieren", requires: ["FEATURE_ROOM_COPY_ENABLED"] }),
	helpUnitFactory({
		id: "ich-kann-mich-nicht-anmelden",
		title: "Ich kann mich nicht anmelden",
		type: "problemloesung",
		topic: "anmelden-und-konto",
		audience: ["alle"],
	}),
	helpUnitFactory({
		id: "erste-schritte-lehrende",
		title: "Erste Schritte für Lehrende",
		type: "einstieg",
		topic: "einstieg",
		audience: ["lehrende"],
	}),
];

const html: Record<string, string> = {
	"was-ist-ein-raum":
		'<div class="help-short" id="was-ist"><p>Ein <strong>Raum</strong> ist ein flexibles Arbeitsumfeld.</p></div><p>Mehr Text.</p>',
	"raum-erstellen": "<ol><li>Klicken Sie auf <strong>Raum erstellen</strong>.</li></ol>",
	"raumrollen-und-rechte":
		'<p>Jedes Mitglied hat eine Berechtigung.</p><h2 id="besitzen">Besitzen</h2><p>Nur eine Person.</p><div class="help-tenant" data-tenants="brb"><p>Brandenburg</p></div>',
};

const searchTexts: HelpSearchTexts = {
	texts: Object.fromEntries(units.map((u) => [u.id, `${u.title} Text`])),
	tenantTexts: { "raumrollen-und-rechte": { brb: "Brandenburg Besonderheit" } },
};

/** Index einer Sprache wie aus virtual:help-content/<sprache> */
export const helpIndexFactory = (overrides: Partial<HelpIndex> = {}): HelpIndex => ({
	locale: "de",
	topics: [
		{ id: "einstieg", title: "Erste Schritte", description: "Der Start je Rolle", icon: "mdiRocketLaunchOutline" },
		{ id: "anmelden-und-konto", title: "Anmelden & Konto", description: "Login", icon: "mdiAccountKeyOutline" },
		{ id: "raeume", title: "Räume", description: "Räume anlegen", teaser: "Anlegen, Mitglieder", icon: "mdiDoorOpen" },
	],
	units,
	guides: [
		{
			id: "anmeldung",
			title: "Anmeldung klappt nicht?",
			summary: "In zwei Fragen zur Lösung.",
			start: "start",
			nodes: {
				start: {
					question: "Was trifft zu?",
					options: [
						{ label: "Passwort vergessen", next: "wer" },
						{ label: "Daten falsch", units: ["ich-kann-mich-nicht-anmelden"] },
					],
				},
				wer: {
					question: "Für wen?",
					options: [{ label: "Für mich", units: ["ich-kann-mich-nicht-anmelden"], hint: "Tipp" }],
				},
			},
		},
	],
	home: {
		top_tasks: { alle: ["raum-erstellen"], lehrende: ["raum-erstellen", "was-ist-ein-raum"] },
		top_problems: ["ich-kann-mich-nicht-anmelden"],
		topic_groups: [
			{ id: "konto", title: "Konto & Hilfe", description: "Für alle", topics: ["anmelden-und-konto"] },
			{ id: "unterricht", title: "Unterricht", description: "Für Lehrende und Lernende", topics: ["raeume"] },
		],
	},
	ui_contexts: { rooms: { label: "Raumübersicht" }, "room-members": { label: "Mitglieder eines Raums" } },
	contexts: {
		"rooms.was-ist": { ref: "was-ist-ein-raum#was-ist" },
		"rooms.erstellen": { ref: "raum-erstellen" },
		"room.rollen": { ref: "raumrollen-und-rechte#besitzen" },
		"room.rollen-kurz": { ref: "raumrollen-und-rechte#kurz" },
		"room.kopieren": { ref: "raum-kopieren" },
		"thr.only": { ref: "nur-thueringen" },
	},
	loadSearchTexts: () => Promise.resolve(searchTexts),
	loadUnitHtml: (id: string) => Promise.resolve(html[id]),
	...overrides,
});

/** Suche über Einheiten wie im Store (ohne Laden); ohne Angabe die Einheiten des Test-Index */
export const helpTestSearch = (list: HelpUnit[] = units) => {
	const index = helpIndexFactory({ units: list });
	const repo = new HelpRepository(index);
	return createHelpSearch(
		repo,
		Object.fromEntries(list.map((u) => [u.id, `${u.title} ${searchTexts.texts[u.id] ?? ""}`])),
		"de"
	);
};

import type { HelpRepository } from "./help-repository";
import { fitsAudience } from "./help-repository";
import type { HelpAudience, HelpHeading, HelpSearchHit, HelpUnit } from "./types";
import MiniSearch, { type SearchResult } from "minisearch";

/**
 * Sofortsuche im Browser über alle sichtbaren Einheiten: Titel, Schlagworte, Kurztext, Überschriften, Volltext.
 * Tippfehler- und präfixtolerant, Umlaute egal, Alltagsbegriffe über Synonyme.
 */
export type SearchLocale = "de" | "en";

/**
 * Umlaute vereinfachen und leicht „stemmen“: Raum/Räume, Passwort/Passwörter (de), room/rooms (en) finden
 * zusammen. Die Umlaut-Faltung gilt in jeder Sprache, damit deutsche Einheiten im englischen Index (Rückfall)
 * auch mit „ae/oe/ue“ gefunden werden.
 */
export const normalizeTerm = (term: string, locale: SearchLocale = "de"): string => {
	let t = term
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/ae/g, "a")
		.replace(/oe/g, "o")
		.replace(/ue/g, "u")
		.replace(/ß/g, "ss");
	if (t.length > 4) {
		t =
			locale === "en"
				? t
						.replace(/(ing|ed)$/, "")
						.replace(/(?<!s)s$/, "")
						.replace(/e$/, "")
				: t.length > 5
					? t.replace(/(ern|en|er|es|e|n|s)$/, "")
					: t;
	}
	return t;
};

/** Alltagsbegriffe → Begriffe der Plattform; werden zusätzlich gesucht */
export const SYNONYMS: Record<SearchLocale, Record<string, string[]>> = {
	de: {
		anlegen: ["erstellen"],
		erstellen: ["anlegen"],
		hinzufugen: ["einladen"],
		einladen: ["hinzufugen"],
		loschen: ["entfernen"],
		kurs: ["raum"],
		kurse: ["raum"],
		team: ["raum"],
		teams: ["raum"],
		klassenraum: ["raum"],
		login: ["anmelden", "anmeldung"],
		einloggen: ["anmelden"],
		anmelden: ["login"],
		kennwort: ["passwort"],
		password: ["passwort"],
		vergessen: ["zurucksetzen"],
		hausaufgabe: ["aufgabe"],
		hausaufgaben: ["aufgabe"],
		abgabe: ["aufgabe"],
		board: ["bereich"],
		pinnwand: ["bereich"],
		thema: ["bereich"],
		themen: ["bereich"],
		"lern-store": ["medienregal"],
		lernstore: ["medienregal"],
		bbb: ["videokonferenz"],
		bigbluebutton: ["videokonferenz"],
		video: ["videokonferenz"],
		konferenz: ["videokonferenz"],
		schuler: ["lernend"],
		schueler: ["lernend"],
		lehrer: ["lehrend", "lehrkraft", "lernbegleit"],
		lehrkraft: ["lernbegleit"],
		lehrend: ["lernbegleit"],
		eltern: ["einverstandniserklarung"],
		datenschutz: ["dsgvo"],
		sprache: ["language"],
		csv: ["import"],
		word: ["office", "collabora"],
		excel: ["office", "collabora"],
		powerpoint: ["office", "collabora"],
	},
	en: {
		login: ["sign in", "log in"],
		"log in": ["sign in"],
		logon: ["sign in"],
		signin: ["sign in"],
		forgot: ["reset"],
		forgotten: ["reset"],
		lost: ["reset"],
		course: ["room"],
		class: ["room"],
		classroom: ["room"],
		team: ["room"],
		homework: ["task"],
		assignment: ["task"],
		meeting: ["video conference"],
		call: ["video conference"],
		zoom: ["video conference"],
		bbb: ["video conference"],
		student: ["students"],
		pupil: ["students"],
		teacher: ["teachers"],
	},
};

/** Wörter, die auf ein Problem hindeuten → Problemlösungen werden bevorzugt */
const PROBLEM_HINT: Record<SearchLocale, RegExp> = {
	de: /nicht|fehler|geht|problem|kann/,
	en: /\bnot\b|n't|cannot|can't|error|problem|issue|fail|wrong|stuck/,
};

/** Bester Abschnitt für einen Treffer: Überschrift mit den meisten gefundenen Begriffen */
export const bestSection = (unit: HelpUnit, terms: string[], locale: SearchLocale = "de"): HelpHeading | undefined => {
	let best: HelpHeading | undefined;
	let bestCount = 0;
	for (const h of unit.headings) {
		const words = h.text
			.split(/[^\p{L}\p{N}]+/u)
			.filter((w) => w.length > 2)
			.map((w) => normalizeTerm(w, locale));
		const count = terms.filter((t) => words.some((w) => w.startsWith(t) || t.startsWith(w))).length;
		if (count > bestCount) [best, bestCount] = [h, count];
	}
	return best;
};

export type HelpSearch = {
	search: (query: string, opts?: { audience?: HelpAudience | null; limit?: number }) => HelpSearchHit[];
};

/**
 * @param texts Klartext je Einheit (Suchtext-Chunk der Sprache, schon um die Blöcke der eigenen Instanz ergänzt)
 */
export const createHelpSearch = (repo: HelpRepository, texts: Record<string, string>, locale: string): HelpSearch => {
	const loc: SearchLocale = locale === "en" ? "en" : "de";
	const ms = new MiniSearch<HelpUnit>({
		fields: ["title", "keywordsText", "summary", "headingsText", "text"],
		storeFields: ["id"],
		extractField: (doc, field) => {
			if (field === "keywordsText") return doc.keywords.join(" ");
			if (field === "headingsText") return doc.headings.map((h) => h.text).join(" ");
			if (field === "text") return texts[doc.id] ?? "";
			return (doc as unknown as Record<string, string>)[field];
		},
		processTerm: (t) => (t.length < 2 ? null : normalizeTerm(t, loc)),
		searchOptions: {
			boost: { title: 5, keywordsText: 4, summary: 2, headingsText: 1.5, text: 1 },
			prefix: true,
			fuzzy: (term) => (term.length > 4 ? 0.2 : false),
			combineWith: "AND",
		},
	});
	ms.addAll(repo.units);

	const search = (query: string, opts: { audience?: HelpAudience | null; limit?: number } = {}): HelpSearchHit[] => {
		const q = query.trim();
		if (q.length < 2) return [];
		const words = q.toLowerCase().split(/\s+/).filter(Boolean);
		const table = SYNONYMS[loc];
		const synonymsOf = (w: string) => table[w] ?? table[normalizeTerm(w, loc)] ?? [];
		// jedes Wort ODER seine Synonyme; alle Wörter UND-verknüpft
		const tree = {
			combineWith: "AND" as const,
			queries: words.map((w) =>
				synonymsOf(w).length ? { combineWith: "OR" as const, queries: [w, ...synonymsOf(w)] } : w
			),
		};
		let results: SearchResult[] = ms.search(tree as never);
		if (results.length < 5) {
			// zu wenig: alle Wörter und Synonyme ODER-verknüpft, mit halbem Gewicht
			const or = ms.search([...words, ...words.flatMap(synonymsOf)].join(" "), { combineWith: "OR" });
			const seen = new Set(results.map((r) => r.id));
			results = [...results, ...or.filter((r) => !seen.has(r.id)).map((r) => ({ ...r, score: r.score * 0.5 }))];
		}
		return results
			.map((r): HelpSearchHit | undefined => {
				const unit = repo.unit(String(r.id));
				if (!unit) return undefined;
				let score = r.score;
				if (opts.audience && opts.audience !== "alle" && fitsAudience(unit, opts.audience)) score *= 1.6;
				if (/Altansicht/.test(unit.title)) score *= 0.5;
				if (unit.type === "problemloesung" && PROBLEM_HINT[loc].test(q.toLowerCase())) score *= 1.5;
				return { unit, score, terms: r.terms, section: bestSection(unit, r.terms, loc) };
			})
			.filter((h): h is HelpSearchHit => h !== undefined)
			.sort((a, b) => b.score - a.score)
			.slice(0, opts.limit ?? 30);
	};

	return { search };
};

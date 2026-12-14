// @ts-check
/**
 * Hilfebereich: liest content/help/** (Einheiten, Themen, Startseite, Problemlöser, Kontexte, Übersetzungen),
 * prüft alles und rendert Markdown zu HTML. Genutzt vom Vite-Plugin (config/vite/help-content-plugin.ts),
 * von `npm run help:validate` und vom KI-Export.
 *
 * Format der Inhalte: content/help/README.md. Architektur: docs/help-center.md.
 */
import { readImageSize } from "./image-size.mjs";
import MarkdownIt from "markdown-it";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

export const DEFAULT_CONTENT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../content/help");
export const DEFAULT_LOCALE = "de";
export const UNIT_ROUTE_PREFIX = "/help/articles/";

export const UNIT_TYPES = /** @type {const} */ (["einstieg", "erklaerung", "anleitung", "referenz", "problemloesung"]);
export const AUDIENCES = /** @type {const} */ (["alle", "lehrende", "lernende", "schulleitung", "admins"]);
/** Instanzen (SC_THEME); `all` = jede Instanz */
export const TENANTS = /** @type {const} */ (["brb", "n21", "thr"]);
/** Kurze Texte (Kontexthilfe im kleinen Fenster): höchstens so viele Zeichen, keine Bilder, Listen, Tabellen */
export const SHORT_TEXT_MAX = 300;

const toPosix = (/** @type {string} */ p) => p.split(sep).join("/");
const idRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isoDate = z
	.union([z.date(), z.string()])
	.transform((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v));

const UnitSchema = z
	.object({
		id: z.string().regex(idRe, "nur a-z, 0-9 und Bindestriche"),
		title: z.string().min(3).max(90),
		type: z.enum(UNIT_TYPES),
		topic: z.string(),
		audience: z.array(z.enum(AUDIENCES)).min(1),
		tenants: z.array(z.enum(["all", ...TENANTS])).min(1),
		summary: z.string().min(10).max(180),
		keywords: z.array(z.string()).default([]),
		ui_contexts: z.array(z.string()).default([]),
		related: z.array(z.string()).max(6).default([]),
		order: z.number().int().default(100),
		status: z.enum(["entwurf", "geprueft"]),
		updated: isoDate,
		steps_time: z.string().optional(),
		prerequisites: z.array(z.string()).optional(),
	})
	.strict();

const UnitTranslationSchema = z
	.object({
		id: z.string().regex(idRe),
		title: z.string().min(3).max(90),
		summary: z.string().min(10).max(180),
		keywords: z.array(z.string()).default([]),
		steps_time: z.string().optional(),
		prerequisites: z.array(z.string()).optional(),
		status: z.enum(["entwurf", "geprueft"]),
		updated: isoDate,
		source_hash: z.string().length(8),
	})
	.strict();

// ---------- Markdown ----------

export const slugify = (/** @type {string} */ s) =>
	s
		.toLowerCase()
		.replace(/ä/g, "ae")
		.replace(/ö/g, "oe")
		.replace(/ü/g, "ue")
		.replace(/ß/g, "ss")
		.replace(/<[^>]+>/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");

const CALLOUT_LABELS = {
	de: { NOTE: "Hinweis", TIP: "Tipp", IMPORTANT: "Wichtig", WARNING: "Achtung", CAUTION: "Vorsicht" },
	en: { NOTE: "Note", TIP: "Tip", IMPORTANT: "Important", WARNING: "Warning", CAUTION: "Caution" },
};

/**
 * Block `::: <name> <werte>` … `:::` als <div>. Zwei Arten:
 *   ::: tenant brb thr   Text nur für diese Instanzen (das Frontend entfernt fremde Blöcke)
 *   ::: kurz was-ist     kurzer, für sich verständlicher Text; per `einheit#was-ist` in der App einblendbar
 * @param {MarkdownIt} md
 */
const blockContainer = (md) => {
	md.block.ruler.before("fence", "help_block", (state, startLine, endLine, silent) => {
		const start = state.bMarks[startLine] + state.tShift[startLine];
		const line = state.src.slice(start, state.eMarks[startLine]);
		const m = line.match(/^:::\s*(tenant|kurz)\s+([a-z0-9 -]+)$/);
		if (!m) return false;
		if (silent) return true;
		let next = startLine + 1;
		while (next < endLine) {
			const s = state.bMarks[next] + state.tShift[next];
			if (state.src.slice(s, state.eMarks[next]).trim() === ":::") break;
			next++;
		}
		const open = state.push("help_block_open", "div", 1);
		if (m[1] === "tenant") {
			open.attrSet("class", "help-tenant");
			open.attrSet("data-tenants", m[2].trim().replace(/\s+/g, " "));
		} else {
			open.attrSet("class", "help-short");
			open.attrSet("id", m[2].trim());
			(state.env.shorts ??= []).push({ id: m[2].trim(), startLine: startLine + 1, endLine: next });
		}
		open.map = [startLine, next];
		const oldMax = state.lineMax;
		state.lineMax = next;
		state.md.block.tokenize(state, startLine + 1, next);
		state.lineMax = oldMax;
		state.push("help_block_close", "div", -1);
		state.line = next + 1;
		return true;
	});
};

/** Überschriften mit stabilen Ankern: „## Rollen {#rollen}“ (fester Anker) oder aus dem Text */
const headingIds = (/** @type {MarkdownIt} */ md) => {
	md.core.ruler.push("help_heading_ids", (state) => {
		const used = new Set();
		const toks = state.tokens;
		for (let i = 0; i < toks.length; i++) {
			if (toks[i].type !== "heading_open") continue;
			const inline = toks[i + 1];
			let fixed = null;
			const children = inline.children ?? [];
			const last = children[children.length - 1];
			const m = last?.type === "text" && last.content.match(/\s*\{#([a-z0-9]+(?:-[a-z0-9]+)*)\}\s*$/);
			if (m && last) {
				fixed = m[1];
				last.content = last.content.slice(0, m.index);
				inline.content = inline.content.replace(/\s*\{#[^}]+\}\s*$/, "");
			}
			const text = children.map((c) => c.content).join("");
			let id = fixed || slugify(text) || "abschnitt";
			if (fixed && used.has(id)) (state.env.duplicateAnchors ??= []).push(id);
			while (used.has(id)) id += "-2";
			used.add(id);
			toks[i].attrSet("id", id);
			(state.env.headings ??= []).push({ level: Number(toks[i].tag.slice(1)), text, id, fixed: !!fixed });
		}
	});
};

/** GitHub-Hinweise: „> [!TIP] …“ */
const callouts = (/** @type {MarkdownIt} */ md) => {
	md.core.ruler.after("block", "help_callouts", (state) => {
		const toks = state.tokens;
		/** @type {Record<string, string>} */
		const labels = CALLOUT_LABELS[/** @type {"de"|"en"} */ (state.env.locale)] ?? CALLOUT_LABELS.de;
		for (let i = 0; i < toks.length; i++) {
			if (toks[i].type !== "blockquote_open") continue;
			const inline = toks[i + 2];
			if (!inline || inline.type !== "inline") continue;
			const m = inline.content.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/);
			if (!m) continue;
			toks[i].tag = "div";
			toks[i].attrSet("class", `help-callout help-callout--${m[1].toLowerCase()}`);
			toks[i].attrSet("data-label", labels[m[1]]);
			for (let j = i + 1; j < toks.length; j++)
				if (toks[j].type === "blockquote_close" && toks[j].level === toks[i].level) {
					toks[j].tag = "div";
					break;
				}
			inline.content = inline.content.slice(m[0].length);
			if (inline.children?.length) {
				const first = inline.children[0];
				first.content = first.content.replace(m[0].trim(), "").replace(/^\s+/, "");
				if (inline.children[1]?.type === "softbreak" && !first.content) inline.children.splice(0, 2);
			}
		}
	});
};

export const createMarkdown = () => {
	const md = new MarkdownIt({ html: false, linkify: false, typographer: true });
	md.use(blockContainer).use(headingIds).use(callouts);
	return md;
};
const md = createMarkdown();

/** Klartext aus Markdown (Suche, KI-Export, Länge kurzer Texte) */
export const toText = (/** @type {string} */ markdown) =>
	md
		.render(
			markdown
				.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
				.replace(/\s*\{#[a-z0-9-]+\}\s*$/gm, "")
				.replace(/^:::.*$/gm, "")
		)
		.replace(/<[^>]+>/g, " ")
		.replace(/&amp;/g, "&")
		.replace(/&[a-z]+;/g, " ")
		.replace(/\s+/g, " ")
		.trim();

/** Text für alle Instanzen und der Text der `::: tenant`-Blöcke je Instanz (für eine Suche je Instanz) */
export const splitTenantText = (/** @type {string} */ body) => {
	/** @type {Record<string, string>} */
	const tenantTexts = {};
	const shared = body.replace(/^:::\s*tenant\s+([a-z0-9 ]+)\n([\s\S]*?)\n:::\s*$/gm, (_, list, inner) => {
		const text = toText(inner);
		for (const t of list.trim().split(/\s+/)) tenantTexts[t] = `${tenantTexts[t] ?? ""} ${text}`.trim();
		return "";
	});
	return { text: toText(shared), tenantTexts };
};

/** Fingerabdruck des deutschen Originals; Übersetzungen merken ihn sich (`source_hash`) */
export const sourceHash = (/** @type {{title: string, summary: string}} */ fm, /** @type {string} */ body) =>
	createHash("sha1")
		.update(JSON.stringify([fm.title, fm.summary, body]))
		.digest("hex")
		.slice(0, 8);

/** Frontmatter und Text einer Markdown-Datei */
export const splitFrontmatter = (/** @type {string} */ raw) => {
	const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
	if (!m) return { data: {}, body: raw.trim() };
	return { data: parseYaml(m[1], { schema: "yaml-1.1" }) ?? {}, body: m[2].trim() };
};

const ASSET_LINK = /\]\((?:\.\.\/)+assets\/(img|docs)\/([^)\s]+)\)/g;
const UNIT_LINK = /\]\(unit:([a-z0-9-]+)(?:#([a-z0-9-]+))?\)/g;

/**
 * Markdown einer Einheit → HTML. Bilder und Dokumente werden zu Platzhaltern `@help-asset:img/x.webp`,
 * die das Vite-Plugin durch gebündelte URLs ersetzt; `unit:`-Links werden zu Routen.
 * @param {string} body
 * @param {{ locale: string, contentDir: string }} opts
 */
export const renderUnit = (body, { locale, contentDir }) => {
	/** @type {string[]} */
	const assets = [];
	const src = body
		.replace(ASSET_LINK, (_, kind, name) => {
			const rel = `${kind}/${decodeURIComponent(name)}`;
			if (!assets.includes(rel)) assets.push(rel);
			return `](@help-asset:${rel})`;
		})
		.replace(UNIT_LINK, (_, id, anchor) => `](${UNIT_ROUTE_PREFIX}${id}${anchor ? `#${anchor}` : ""})`);
	/** @type {{ locale: string, headings?: {level: number, text: string, id: string, fixed: boolean}[], shorts?: {id: string, startLine: number, endLine: number}[], duplicateAnchors?: string[] }} */
	const env = { locale };
	const html = md
		.render(src, env)
		.replace(/<img src="@help-asset:([^"]+)" alt="([^"]*)">/g, (_, rel, alt) => {
			const size = readImageSize(join(contentDir, "assets", rel));
			const dims = size ? ` width="${size.width}" height="${size.height}"` : "";
			return `<img src="@help-asset:${rel}" alt="${alt}"${dims} loading="lazy" decoding="async" data-zoomable>`;
		})
		.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');

	// Kurztexte (`::: kurz name`): als eigenes, kleines HTML für die Kontexthilfe
	const lines = src.split("\n");
	/** @type {Record<string, string>} */
	const shorts = {};
	/** @type {Record<string, string>} */
	const shortTexts = {};
	for (const s of env.shorts ?? []) {
		const inner = lines.slice(s.startLine, s.endLine).join("\n");
		shorts[s.id] = md.render(inner, { locale }).trim();
		shortTexts[s.id] = toText(inner);
	}
	return {
		html,
		assets,
		headings: (env.headings ?? []).map(({ level, text, id, fixed }) => ({ level, text, id, fixed })),
		shorts,
		shortTexts,
		duplicateAnchors: env.duplicateAnchors ?? [],
	};
};

// ---------- Einlesen ----------

/** @param {string} dir @returns {string[]} */
const listMarkdown = (dir) =>
	existsSync(dir)
		? readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
				e.isDirectory() ? listMarkdown(join(dir, e.name)) : e.name.endsWith(".md") ? [join(dir, e.name)] : []
			)
		: [];
/** @param {string} file */
const readYaml = (file) => (existsSync(file) ? parseYaml(readFileSync(file, "utf8")) : null);

const FORBIDDEN = /** @type {[RegExp, string][]} */ ([
	[/docs\.dbildungscloud\.de|confluence/i, "Verweis auf Confluence/docs.dbildungscloud.de"],
	[
		/Schüler:innen|Schüler\*innen|SchülerInnen|Nutzer:innen|Lehrer:innen/,
		"gegenderte Form – neutralen Begriff verwenden (Lernende, Nutzende, Lehrende)",
	],
	[/\bSuS\b/, "Abkürzung SuS – „Lernende“ verwenden"],
	[/!\[(Bild|image|)\]\(/i, "Bild ohne aussagekräftigen Alt-Text"],
	[/In diesem (Artikel|Abschnitt) (erfahren|zeigen)/i, "Einleitungsfloskel"],
]);

/**
 * Liest und prüft alle Inhalte.
 * @param {{ contentDir?: string, knownFlags?: Set<string>, knownSchoolFeatures?: Set<string> }} [opts]
 */
export const loadHelpContent = ({ contentDir = DEFAULT_CONTENT_DIR, knownFlags, knownSchoolFeatures } = {}) => {
	/** @type {string[]} */
	const errors = [];
	/** @type {string[]} */
	const warnings = [];
	const err = (/** @type {string} */ where, /** @type {string} */ msg) => errors.push(`${where}: ${msg}`);
	const warn = (/** @type {string} */ where, /** @type {string} */ msg) => warnings.push(`${where}: ${msg}`);
	const rel = (/** @type {string} */ file) => toPosix(relative(contentDir, file));

	/** @type {{id: string, title: string, description: string, teaser?: string, icon: string}[]} */
	const topics = readYaml(join(contentDir, "topics.yml")) ?? [];
	const topicIds = topics.map((t) => t.id);
	/** @type {Record<string, {label: string, pseudo?: boolean}>} */
	const uiContexts = readYaml(join(contentDir, "ui-contexts.yml")) ?? {};

	// --- deutsche Einheiten
	const units = [];
	const byId = new Map();
	const usedAssets = new Set();
	for (const file of listMarkdown(join(contentDir, "units"))) {
		const where = rel(file);
		let parsed;
		try {
			parsed = splitFrontmatter(readFileSync(file, "utf8"));
		} catch (e) {
			err(where, `Frontmatter nicht lesbar: ${/** @type {Error} */ (e).message}`);
			continue;
		}
		const res = UnitSchema.safeParse(parsed.data);
		if (!res.success) {
			for (const issue of res.error.issues) err(where, `Frontmatter ${issue.path.join(".")}: ${issue.message}`);
			continue;
		}
		const fm = res.data;
		const body = parsed.body;
		if (!topicIds.includes(fm.topic)) err(where, `unbekanntes Thema ${fm.topic} (siehe topics.yml)`);
		if (basename(file, ".md") !== fm.id) err(where, `Dateiname muss ${fm.id}.md sein`);
		if (basename(dirname(file)) !== fm.topic) err(where, `liegt nicht im Ordner des Themas ${fm.topic}`);
		if (byId.has(fm.id)) err(where, `doppelte id ${fm.id} (auch in ${byId.get(fm.id).where})`);
		for (const c of fm.ui_contexts)
			if (!uiContexts[c]) err(where, `unbekannter ui_context „${c}“ (siehe ui-contexts.yml)`);
		if (/^#\s/m.test(body)) warn(where, "enthält #-Überschrift (der Titel kommt aus dem Frontmatter)");
		const prose = body.replace(/\*\*[^*]+\*\*/g, "");
		for (const [re, msg] of FORBIDDEN) if (re.test(re.source.startsWith("!") ? body : prose)) warn(where, msg);
		const words = body
			.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
			.split(/\s+/)
			.filter(Boolean).length;
		if (words > 400) warn(where, `${words} Wörter – bitte aufteilen (Ziel 60–250)`);
		if (fm.type === "anleitung" && !/^\s*1\.\s/m.test(body)) warn(where, "Anleitung ohne nummerierte Schritte");
		if (
			fm.audience.length === 1 &&
			fm.audience[0] === "lernende" &&
			/\b(Sie|Ihr|Ihre|Ihren|Ihnen)\b/.test(body.replace(/^\s*>.*$/gm, ""))
		)
			warn(where, "Lernenden-Einheit siezt (bitte duzen)");

		const rendered = renderUnit(body, { locale: DEFAULT_LOCALE, contentDir });
		for (const a of rendered.duplicateAnchors) err(where, `fester Anker {#${a}} doppelt vergeben`);
		for (const a of rendered.assets) {
			if (!existsSync(join(contentDir, "assets", a))) err(where, `fehlende Datei assets/${a}`);
			usedAssets.add(a);
		}
		for (const [id, html] of Object.entries(rendered.shorts)) {
			if (rendered.headings.some((h) => h.id === id)) err(where, `::: kurz ${id}: Name ist schon ein Abschnittsanker`);
			if (/<(img|ol|ul|table)\b/.test(html) || rendered.shortTexts[id].length > SHORT_TEXT_MAX)
				warn(
					where,
					`::: kurz ${id}: kein kurzer Text (höchstens ${SHORT_TEXT_MAX} Zeichen, ohne Bild, Liste, Tabelle)`
				);
		}
		const unit = {
			fm,
			body,
			where,
			words,
			hash: sourceHash(fm, body),
			...rendered,
			...splitTenantText(body),
			prerequisitesHtml: fm.prerequisites?.map((x) => md.renderInline(x)),
			links: [...body.matchAll(UNIT_LINK)].map((m) => ({ id: m[1], anchor: m[2] })),
		};
		units.push(unit);
		byId.set(fm.id, unit);
	}
	const anchorsOf = (/** @type {any} */ u) => [
		...u.headings.map((/** @type {any} */ h) => h.id),
		...Object.keys(u.shorts),
	];

	for (const u of units) {
		for (const { id, anchor } of u.links) {
			const target = byId.get(id);
			if (!target) err(u.where, `Link auf unbekannte Einheit unit:${id}`);
			else if (anchor && !anchorsOf(target).includes(anchor))
				err(
					u.where,
					`Link unit:${id}#${anchor}: Abschnitt gibt es nicht (vorhanden: ${anchorsOf(target).join(", ") || "keine"})`
				);
		}
		for (const r of u.fm.related) if (!byId.has(r)) warn(u.where, `related: unbekannte Einheit ${r}`);
	}

	// --- Problemlöser und Startseite
	const guides = [];
	const guideDir = join(contentDir, "guides");
	if (existsSync(guideDir))
		for (const f of readdirSync(guideDir)
			.filter((f) => f.endsWith(".yml"))
			.sort()) {
			const g = readYaml(join(guideDir, f));
			for (const [nid, n] of Object.entries(g.nodes ?? {}))
				for (const o of /** @type {any} */ (n).options ?? []) {
					if (o.next && !g.nodes[o.next]) err(`guides/${f}`, `Knoten ${nid}: unbekanntes Ziel ${o.next}`);
					for (const uid of o.units ?? [])
						if (!byId.has(uid)) err(`guides/${f}`, `Knoten ${nid}: unbekannte Einheit ${uid}`);
				}
			guides.push(g);
		}
	const home = readYaml(join(contentDir, "home.yml")) ?? { top_tasks: {}, top_problems: [], topic_groups: [] };
	for (const [aud, list] of Object.entries(home.top_tasks ?? {}))
		for (const uid of /** @type {string[]} */ (list))
			if (!byId.has(uid)) err("home.yml", `top_tasks.${aud}: unbekannte Einheit ${uid}`);
	for (const uid of home.top_problems ?? [])
		if (!byId.has(uid)) err("home.yml", `top_problems: unbekannte Einheit ${uid}`);
	for (const g of home.topic_groups ?? [])
		for (const t of g.topics) if (!topicIds.includes(t)) err("home.yml", `topic_groups: unbekanntes Thema ${t}`);

	// --- Funktionsabhängige Hilfe (features.yml)
	const features = readYaml(join(contentDir, "features.yml")) ?? {};
	const rules = { topics: features.topics ?? {}, units: features.units ?? {}, sections: features.sections ?? {} };
	for (const [kind, map] of Object.entries(rules))
		for (const [key, list] of Object.entries(/** @type {Record<string, string[]>} */ (map))) {
			const [uid, anchor] = key.split("#");
			if (kind === "topics" && !topicIds.includes(key)) err("features.yml", `unbekanntes Thema ${key}`);
			if (kind !== "topics" && !byId.has(uid)) err("features.yml", `unbekannte Einheit ${uid}`);
			if (
				kind === "sections" &&
				byId.has(uid) &&
				!byId.get(uid).headings.some((/** @type {any} */ h) => h.id === anchor)
			)
				err("features.yml", `${key}: Abschnitt gibt es nicht`);
			for (const r of list) {
				if (!/^(!?FEATURE_[A-Z0-9_]+|school:[A-Za-z]+)$/.test(r))
					err("features.yml", `${key}: ungültige Bedingung ${r}`);
				const flag = r.replace(/^!/, "");
				if (knownFlags && flag.startsWith("FEATURE_") && !knownFlags.has(flag))
					err("features.yml", `${key}: unbekanntes Flag ${flag}`);
				if (knownSchoolFeatures && r.startsWith("school:") && !knownSchoolFeatures.has(r.slice(7)))
					err("features.yml", `${key}: unbekannte Schul-Funktion ${r.slice(7)}`);
			}
		}

	// --- Kontexthilfe (kontexte.yml): Schlüssel aus dem Code → Ziel in der Hilfe
	/** @type {Record<string, {ref: string, form?: string}>} */
	const contexts = {};
	for (const [key, value] of Object.entries(readYaml(join(contentDir, "kontexte.yml")) ?? {})) {
		const entry = typeof value === "string" ? { ref: value } : /** @type {{ref: string, form?: string}} */ (value);
		if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(key)) err("kontexte.yml", `${key}: Schlüssel nur aus a-z, 0-9, - und .`);
		const [uid, anchor] = String(entry?.ref ?? "").split("#");
		const target = byId.get(uid);
		if (!target) err("kontexte.yml", `${key}: unbekannte Einheit ${uid}`);
		else if (anchor && anchor !== "kurz" && !anchorsOf(target).includes(anchor))
			err("kontexte.yml", `${key}: ${uid}#${anchor} gibt es nicht (vorhanden: kurz, ${anchorsOf(target).join(", ")})`);
		if (entry?.form && !["fenster", "seitenleiste"].includes(entry.form))
			err("kontexte.yml", `${key}: form ist fenster oder seitenleiste`);
		contexts[key] = { ref: entry.ref, ...(entry.form ? { form: entry.form } : {}) };
	}

	// --- Übersetzungen
	/** @type {Record<string, any>} */
	const translations = {};
	const i18nDir = join(contentDir, "i18n");
	const locales = existsSync(i18nDir)
		? readdirSync(i18nDir, { withFileTypes: true })
				.filter((e) => e.isDirectory())
				.map((e) => e.name)
		: [];
	for (const loc of locales) {
		const dir = join(i18nDir, loc);
		const T = (translations[loc] = { units: new Map(), topics: {}, ui_contexts: {}, topic_groups: {}, guides: {} });
		for (const file of listMarkdown(join(dir, "units"))) {
			const where = rel(file);
			let parsed;
			try {
				parsed = splitFrontmatter(readFileSync(file, "utf8"));
			} catch (e) {
				err(where, `Frontmatter nicht lesbar: ${/** @type {Error} */ (e).message}`);
				continue;
			}
			const res = UnitTranslationSchema.safeParse(parsed.data);
			if (!res.success) {
				for (const issue of res.error.issues) err(where, `Frontmatter ${issue.path.join(".")}: ${issue.message}`);
				continue;
			}
			const fm = res.data;
			const orig = byId.get(fm.id);
			if (!orig) {
				err(where, `zu ${fm.id} gibt es keine deutsche Einheit`);
				continue;
			}
			if (basename(file, ".md") !== fm.id) err(where, `Dateiname muss ${fm.id}.md sein`);
			const body = parsed.body;
			const r = renderUnit(body, { locale: loc, contentDir });
			const want = orig.headings.map((/** @type {any} */ h) => `${h.level}:${h.id}`).join("|");
			if (r.headings.map((h) => `${h.level}:${h.id}`).join("|") !== want)
				err(where, "Abschnitte/Anker weichen vom Original ab");
			if (Object.keys(r.shorts).join("|") !== Object.keys(orig.shorts).join("|"))
				err(where, "::: kurz-Blöcke weichen vom Original ab");
			const tenantLines = (/** @type {string} */ b) =>
				(b.match(/^:::\s*tenant\s+.*$/gm) ?? []).map((l) => l.replace(/\s+/g, " ").trim()).join("|");
			if (tenantLines(body) !== tenantLines(orig.body)) err(where, "::: tenant-Blöcke weichen vom Original ab");
			for (const a of r.assets) {
				if (!existsSync(join(contentDir, "assets", a))) err(where, `fehlende Datei assets/${a}`);
				usedAssets.add(a);
			}
			for (const m of body.matchAll(UNIT_LINK)) {
				const target = byId.get(m[1]);
				if (!target) err(where, `Link auf unbekannte Einheit unit:${m[1]}`);
				else if (m[2] && !anchorsOf(target).includes(m[2]))
					err(where, `Link unit:${m[1]}#${m[2]}: Abschnitt gibt es nicht`);
			}
			const stale = fm.source_hash !== orig.hash;
			if (stale) warn(where, `Quelle hat sich geändert – Übersetzung prüfen, dann source_hash: ${orig.hash} setzen`);
			T.units.set(fm.id, {
				fm,
				body,
				where,
				stale,
				words: body
					.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
					.split(/\s+/)
					.filter(Boolean).length,
				...r,
				...splitTenantText(body),
				prerequisitesHtml: fm.prerequisites?.map((x) => md.renderInline(x)),
			});
		}
		T.topics = readYaml(join(dir, "topics.yml")) ?? {};
		for (const id of Object.keys(T.topics))
			if (!topicIds.includes(id)) err(`i18n/${loc}/topics.yml`, `unbekanntes Thema ${id}`);
		T.ui_contexts = readYaml(join(dir, "ui-contexts.yml")) ?? {};
		T.topic_groups = (readYaml(join(dir, "home.yml")) ?? {}).topic_groups ?? {};
		const gdir = join(dir, "guides");
		if (existsSync(gdir))
			for (const f of readdirSync(gdir).filter((f) => f.endsWith(".yml"))) {
				const g = readYaml(join(gdir, f));
				const orig = guides.find((x) => x.id === g.id);
				if (!orig) err(`i18n/${loc}/guides/${f}`, `zu ${g.id} gibt es keinen deutschen Problemlöser`);
				else T.guides[g.id] = g;
			}
	}

	// --- ungenutzte Dateien blähen Repository und Build auf
	for (const kind of ["img", "docs"]) {
		const dir = join(contentDir, "assets", kind);
		if (existsSync(dir))
			for (const f of readdirSync(dir))
				if (!usedAssets.has(`${kind}/${f}`)) warn(`assets/${kind}/${f}`, "wird von keiner Einheit verwendet – löschen");
	}

	return {
		contentDir,
		topics,
		uiContexts,
		units,
		byId,
		guides,
		home,
		rules,
		contexts,
		translations,
		locales: [DEFAULT_LOCALE, ...locales],
		errors,
		warnings,
	};
};

/** Flags (env-config.store.ts) und Schul-Funktionen (generierte API), um features.yml zu prüfen */
export const readKnownFeatureNames = (repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..")) => {
	const read = (/** @type {string} */ p) =>
		existsSync(join(repoRoot, p)) ? readFileSync(join(repoRoot, p), "utf8") : "";
	const env =
		read("src/modules/data/env/env-config.store.ts") + read("src/generated/serverApi/v3/models/config-response.ts");
	const school = read("src/generated/serverApi/v3/models/school-feature.ts");
	return {
		knownFlags: new Set([...env.matchAll(/^\s*'?(FEATURE_[A-Z0-9_]+)'?\??:/gm)].map((m) => m[1])),
		knownSchoolFeatures: new Set([...school.matchAll(/^\s*[A-Z_]+ = '([A-Za-z]+)'/gm)].map((m) => m[1])),
	};
};

/**
 * Bedingungen je Einheit und Abschnitt aus features.yml: Thema + Einheit gelten für die Einheit,
 * Abschnittsregeln für den Abschnitt und seine Unterabschnitte.
 * @param {any} content Ergebnis von loadHelpContent
 * @param {any} unit
 */
export const requirementsOf = (content, unit) => {
	const own = [...(content.rules.topics[unit.fm.topic] ?? []), ...(content.rules.units[unit.fm.id] ?? [])];
	/** @type {Record<string, string[]>} */
	const sections = {};
	let current = /** @type {string[]|undefined} */ (undefined);
	let currentLevel = 0;
	for (const h of unit.headings) {
		const rule = content.rules.sections[`${unit.fm.id}#${h.id}`];
		if (rule) [current, currentLevel] = [rule, h.level];
		else if (current && h.level <= currentLevel) current = undefined;
		if (current) sections[h.id] = current;
	}
	return {
		requires: own.length ? own : undefined,
		sectionRequires: Object.keys(sections).length ? sections : undefined,
	};
};

/**
 * Index einer Sprache: alles, was Listen, Startseite und Kontexthilfe brauchen – ohne Volltext und HTML.
 * Fehlt eine Übersetzung, steht die deutsche Fassung drin (`lang: "de"`).
 * @param {any} content Ergebnis von loadHelpContent
 * @param {string} locale
 */
export const buildIndex = (content, locale) => {
	const T = locale === DEFAULT_LOCALE ? null : content.translations[locale];
	const units = content.units.map((/** @type {any} */ u) => {
		const t = T?.units.get(u.fm.id);
		const src = t ?? u;
		const { requires, sectionRequires } = requirementsOf(content, u);
		return {
			id: u.fm.id,
			title: src.fm.title,
			summary: src.fm.summary,
			keywords: src.fm.keywords,
			type: u.fm.type,
			topic: u.fm.topic,
			audience: u.fm.audience,
			tenants: u.fm.tenants,
			ui_contexts: u.fm.ui_contexts,
			related: u.fm.related.filter((/** @type {string} */ r) => content.byId.has(r)),
			order: u.fm.order,
			status: src.fm.status,
			updated: src.fm.updated,
			...(src.fm.steps_time ? { steps_time: src.fm.steps_time } : {}),
			...(src.prerequisitesHtml ? { prerequisites: src.prerequisitesHtml } : {}),
			headings: src.headings
				.filter((/** @type {any} */ h) => h.level <= 3)
				.map(({ level, text, id }) => ({ level, text, id })),
			shorts: src.shorts,
			has_tenant_blocks: /class="help-tenant"/.test(src.html),
			words: src.words,
			lang: t ? locale : DEFAULT_LOCALE,
			...(t?.stale ? { stale: true } : {}),
			...(requires ? { requires } : {}),
			...(sectionRequires ? { section_requires: sectionRequires } : {}),
		};
	});
	const topics = content.topics
		.map((/** @type {any} */ tp) => (T?.topics[tp.id] ? { ...tp, teaser: undefined, ...T.topics[tp.id] } : tp))
		.map((/** @type {any} */ tp) => ({
			...tp,
			...(content.rules.topics[tp.id] ? { requires: content.rules.topics[tp.id] } : {}),
		}));
	const guides = content.guides.map((/** @type {any} */ g) => {
		const t = T?.guides[g.id];
		if (!t) return g;
		return {
			...g,
			title: t.title ?? g.title,
			summary: t.summary ?? g.summary,
			nodes: Object.fromEntries(
				Object.entries(g.nodes).map(([nid, n]) => {
					const tn = t.nodes?.[nid];
					if (!tn) return [nid, n];
					const node = /** @type {any} */ (n);
					return [
						nid,
						{
							...node,
							question: tn.question ?? node.question,
							text: tn.text ?? node.text,
							options: node.options?.map((/** @type {any} */ o, /** @type {number} */ i) => ({
								...o,
								label: tn.options?.[i]?.label ?? o.label,
								hint: tn.options?.[i]?.hint ?? o.hint,
							})),
						},
					];
				})
			),
		};
	});
	return {
		locale,
		topics,
		units,
		guides,
		home: {
			...content.home,
			topic_groups: (content.home.topic_groups ?? []).map((/** @type {any} */ g) => ({
				...g,
				...(T?.topic_groups[g.id] ?? {}),
			})),
		},
		ui_contexts: Object.fromEntries(
			Object.entries(content.uiContexts).map(([k, v]) => [k, T?.ui_contexts[k] ? { ...v, label: T.ui_contexts[k] } : v])
		),
		contexts: content.contexts,
	};
};

/**
 * Suchtexte einer Sprache: Klartext je Einheit für alle Instanzen plus der Text der `::: tenant`-Blöcke je Instanz.
 * @param {any} content @param {string} locale
 */
export const buildSearchTexts = (content, locale) => {
	const T = locale === DEFAULT_LOCALE ? null : content.translations[locale];
	/** @type {Record<string, string>} */
	const texts = {};
	/** @type {Record<string, Record<string, string>>} */
	const tenantTexts = {};
	for (const u of content.units) {
		const src = T?.units.get(u.fm.id) ?? u;
		texts[u.fm.id] = src.text;
		if (Object.keys(src.tenantTexts).length) tenantTexts[u.fm.id] = src.tenantTexts;
	}
	return { texts, tenantTexts };
};

/** HTML und Bilder einer Einheit in einer Sprache (oder undefined, wenn es sie dort nicht gibt) */
export const unitSource = (/** @type {any} */ content, /** @type {string} */ locale, /** @type {string} */ id) =>
	locale === DEFAULT_LOCALE ? content.byId.get(id) : content.translations[locale]?.units.get(id);

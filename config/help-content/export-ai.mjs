#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
/**
 * Exportiert die Hilfe als KI-taugliche Abschnitte (Embeddings/RAG, Support-Chatbot, MCP-Server).
 * Jeder Abschnitt trägt genug Metadaten, um zu zitieren und zurückzuverlinken.
 *
 * Aufruf: npm run help:export-ai [-- --out dist/help-export --base-url https://example.org --locale de]
 * Schreibt help-chunks.jsonl (ein Abschnitt je Zeile), llms.txt (Übersicht) und llms-full.txt (Volltext).
 */
import { DEFAULT_LOCALE, loadHelpContent, toText, UNIT_ROUTE_PREFIX, unitSource } from "./help-content.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > -1 ? process.argv[i + 1] : fallback;
};
const outDir = resolve(arg("out", "dist/help-export"));
const baseUrl = arg("base-url", "").replace(/\/$/, "");
const locale = arg("locale", DEFAULT_LOCALE);
const content = loadHelpContent();

const chunks = [];
for (const u of content.units) {
	const src = unitSource(content, locale, u.fm.id) ?? u;
	// Abschnitte an ##/###-Überschriften; Text vor der ersten Überschrift gehört zur Einheit selbst
	const parts = src.body.split(/^(?=#{2,3}\s)/m);
	let hi = 0;
	const headings = src.headings.filter((/** @type {any} */ h) => h.level <= 3);
	for (const part of parts) {
		const heading = /^#{2,3}\s/.test(part) ? headings[hi++] : null;
		// ::: tenant-Blöcke bleiben drin, markiert mit ihren Instanzen
		const marked = part.replace(/^:::\s*tenant\s+(.+)$/gm, "[nur $1]").replace(/^:::\s*kurz\s+.+$/gm, "");
		const text = toText(marked.replace(/^#{2,3}\s.*$/m, ""));
		if (!text) continue;
		chunks.push({
			id: heading ? `${u.fm.id}#${heading.id}` : u.fm.id,
			url: `${baseUrl}${UNIT_ROUTE_PREFIX}${u.fm.id}${heading ? `#${heading.id}` : ""}`,
			locale: src === u ? DEFAULT_LOCALE : locale,
			unit: u.fm.id,
			title: src.fm.title,
			section: heading?.text ?? null,
			topic: u.fm.topic,
			type: u.fm.type,
			audience: u.fm.audience,
			tenants: u.fm.tenants,
			status: src.fm.status,
			updated: src.fm.updated,
			text,
		});
	}
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "help-chunks.jsonl"), chunks.map((c) => JSON.stringify(c)).join("\n") + "\n");
const llms = [
	"# Hilfebereich Schul-Cloud",
	"",
	"> Kurze Hilfe-Einheiten für Lehrende, Lernende, Schulleitung und Admins der Instanzen Brandenburg, Niedersachsen und Thüringen.",
	"",
	...content.topics.flatMap((/** @type {any} */ t) => {
		const list = content.units.filter((/** @type {any} */ u) => u.fm.topic === t.id);
		return list.length
			? [
					`## ${t.title}`,
					"",
					...list.map(
						(/** @type {any} */ u) => `- [${u.fm.title}](${baseUrl}${UNIT_ROUTE_PREFIX}${u.fm.id}): ${u.fm.summary}`
					),
					"",
				]
			: [];
	}),
].join("\n");
writeFileSync(join(outDir, "llms.txt"), llms);
writeFileSync(
	join(outDir, "llms-full.txt"),
	content.units.map((/** @type {any} */ u) => `# ${u.fm.title}\n\n${u.fm.summary}\n\n${u.text}\n`).join("\n")
);
console.log(`${chunks.length} Abschnitte aus ${content.units.length} Einheiten → ${outDir}`);

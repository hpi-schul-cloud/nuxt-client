#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
// Gerüst für eine Übersetzung: deutscher Text mit festen Ankern an jeder Überschrift und dem source_hash.
// Aufruf: npm run help:scaffold -- <sprache> <einheit-id>  → Ausgabe nach content/help/i18n/<sprache>/units/<thema>/<id>.md kopieren
import { loadHelpContent } from "./help-content.mjs";

const [locale, id] = process.argv.slice(2);
const content = loadHelpContent();
const unit = id ? content.byId.get(id) : undefined;
if (!locale || !unit) {
	console.error(
		`Aufruf: npm run help:scaffold -- <sprache> <einheit-id>${id ? `  (Einheit „${id}“ gibt es nicht)` : ""}`
	);
	process.exit(1);
}
let i = 0;
const body = unit.body.replace(
	/^(#{1,6})\s+(.*?)(?:\s*\{#[a-z0-9-]+\})?\s*$/gm,
	(/** @type {string} */ _, /** @type {string} */ hashes, /** @type {string} */ text) =>
		`${hashes} ${text} {#${unit.headings[i++]?.id}}`
);
const q = (/** @type {unknown} */ v) => JSON.stringify(v);
console.log(
	[
		"---",
		`id: ${unit.fm.id}`,
		`title: ${q(unit.fm.title)}`,
		`summary: ${q(unit.fm.summary)}`,
		`keywords: ${q(unit.fm.keywords)}`,
		...(unit.fm.steps_time ? [`steps_time: ${q(unit.fm.steps_time)}`] : []),
		...(unit.fm.prerequisites
			? ["prerequisites:", ...unit.fm.prerequisites.map((/** @type {string} */ x) => `  - ${q(x)}`)]
			: []),
		"status: entwurf",
		`updated: ${new Date().toISOString().slice(0, 10)}`,
		`source_hash: "${unit.hash}"`,
		"---",
		"",
		body,
	].join("\n")
);

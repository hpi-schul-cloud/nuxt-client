#!/usr/bin/env node
/* eslint-disable no-console -- CLI script */
// Prüft die Hilfeinhalte: Frontmatter, Links bis auf den Abschnitt, Bilder, Übersetzungen, Problemlöser,
// Startseite, features.yml und kontexte.yml.
// Aufruf: npm run help:validate [-- --strict] [-- --topic raeume]   (--strict: auch Warnungen brechen ab)
import { loadHelpContent, readKnownFeatureNames } from "./help-content.mjs";

const strict = process.argv.includes("--strict");
const topicArg = process.argv.indexOf("--topic");
const topic = topicArg > -1 ? process.argv[topicArg + 1] : null;
const content = loadHelpContent(readKnownFeatureNames());
const scoped = (/** @type {string[]} */ list) => (topic ? list.filter((l) => l.includes(`/${topic}/`)) : list);
const errors = scoped(content.errors);
const warnings = scoped(content.warnings);

warnings.forEach((w) => console.warn(`⚠  ${w}`));
errors.forEach((e) => console.error(`✖  ${e}`));
for (const [locale, t] of Object.entries(content.translations)) {
	const n = t.units.size;
	console.log(`ℹ  ${locale}: ${n}/${content.units.length} Einheiten übersetzt, der Rest wird auf Deutsch angezeigt`);
}
console.log(
	`${content.units.length} Einheiten in ${content.topics.length} Themen, ${Object.keys(content.contexts).length} Kontextpunkte geprüft: ${errors.length} Fehler, ${warnings.length} Warnungen`
);
process.exit(errors.length > 0 || (strict && warnings.length > 0) ? 1 : 0);

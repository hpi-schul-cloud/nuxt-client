import {
	buildIndex,
	buildSearchTexts,
	DEFAULT_CONTENT_DIR,
	DEFAULT_LOCALE,
	loadHelpContent,
	readKnownFeatureNames,
	unitSource,
} from "../help-content/help-content.mjs";
import { join } from "node:path";
import type { Plugin } from "vite";

const PREFIX = "virtual:help-content";
const RESOLVED_PREFIX = `\0${PREFIX}`;

type Content = ReturnType<typeof loadHelpContent>;

/**
 * Code der virtuellen Module. Exportiert für Tests.
 *
 *   virtual:help-content                  Sprachen, jede als Lazy-Import ihres Index
 *   virtual:help-content/<sprache>        Index: Themen, Startseite, Problemlöser, Kontexte und je Einheit Titel,
 *                                         Kurztext, Abschnitte, Kurztexte, Filterfelder – ohne Volltext und HTML.
 *                                         Fehlt eine Übersetzung, steht die deutsche Einheit drin (lang: "de").
 *   virtual:help-content/<sprache>/search Klartext je Einheit (für die Suche) plus Text der ::: tenant-Blöcke
 *   virtual:help-content/<sprache>/unit/<id>  HTML einer Einheit und ihre Bilder
 *
 * Jedes Modul wird ein eigener Chunk: Der Browser lädt nur die Sprache der Nutzenden, die Suchtexte erst bei
 * der ersten Suche und eine Einheit (mit ihren Bildern) erst, wenn sie gezeigt wird. Andere Sprachen werden
 * nie mitgeladen; eine nicht übersetzte Einheit verweist auf den Chunk der deutschen Fassung.
 */
export const createHelpContentModules = (contentDir: string = DEFAULT_CONTENT_DIR) => {
	let cache: Content | null = null;
	const get = (): Content => (cache ??= loadHelpContent({ contentDir, ...readKnownFeatureNames() }));

	const root = () => {
		const { locales } = get();
		const entries = locales.map(
			(l: string) => `${JSON.stringify(l)}: () => import(${JSON.stringify(`${PREFIX}/${l}`)})`
		);
		return [
			`export const defaultLocale = ${JSON.stringify(DEFAULT_LOCALE)};`,
			`export const locales = {${entries.join(",")}};`,
		].join("\n");
	};

	const index = (locale: string) => {
		const content = get();
		const data = buildIndex(content, locale);
		const loaders = data.units.map(
			(u: { id: string; lang: string }) =>
				`${JSON.stringify(u.id)}: () => import(${JSON.stringify(`${PREFIX}/${u.lang}/unit/${u.id}`)})`
		);
		return [
			`const unitLoaders = {${loaders.join(",")}};`,
			`export default {`,
			...Object.entries(data).map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`),
			`  loadSearchTexts: () => import(${JSON.stringify(`${PREFIX}/${locale}/search`)}),`,
			// nur eigene Schlüssel: „/help/articles/constructor“ ist „nicht gefunden“, kein TypeError
			`  loadUnitHtml: (id) => Object.hasOwn(unitLoaders, id) ? unitLoaders[id]().then((m) => m.default) : Promise.resolve(undefined),`,
			`};`,
		].join("\n");
	};

	const search = (locale: string) => {
		const { texts, tenantTexts } = buildSearchTexts(get(), locale);
		return [
			`export const texts = ${JSON.stringify(texts)};`,
			`export const tenantTexts = ${JSON.stringify(tenantTexts)};`,
		].join("\n");
	};

	const unit = (locale: string, id: string) => {
		const content = get();
		const source = unitSource(content, locale, id);
		if (!source) return `export default undefined;`;
		const assets: string[] = source.assets;
		const imports = assets.map(
			(rel, i) => `import asset${i} from ${JSON.stringify(`${join(content.contentDir, "assets", rel)}?url`)};`
		);
		const map = assets.map((rel, i) => `${JSON.stringify(rel)}: asset${i}`);
		return [
			...imports,
			`const assets = {${map.join(",")}};`,
			`export default ${JSON.stringify(source.html)}.replace(/@help-asset:([^"]+)/g, (m, p) => Object.hasOwn(assets, p) ? assets[p] : m);`,
		].join("\n");
	};

	/** Code für eine aufgelöste ID, oder undefined, wenn es nicht unsere ist */
	const load = (resolvedId: string): string | undefined => {
		if (!resolvedId.startsWith(RESOLVED_PREFIX)) return undefined;
		const path = resolvedId.slice(RESOLVED_PREFIX.length);
		if (path === "") return root();
		const [, locale, kind, ...rest] = path.split("/");
		if (!get().locales.includes(locale)) return undefined;
		if (!kind) return index(locale);
		if (kind === "search") return search(locale);
		if (kind === "unit") return unit(locale, rest.join("/"));
		return undefined;
	};

	return { load, get, clear: () => (cache = null) };
};

/**
 * Macht content/help/** als gestuft geladene virtuelle Module verfügbar (siehe createHelpContentModules).
 * Im Dev-Server lösen Änderungen an den Inhalten ein Neuladen aus; Prüfmeldungen erscheinen im Terminal.
 * Im Build bricht ein Inhaltsfehler den Build ab.
 */
export const HelpContent = (options: { contentDir?: string } = {}): Plugin => {
	const contentDir = options.contentDir ?? DEFAULT_CONTENT_DIR;
	const modules = createHelpContentModules(contentDir);
	let isBuild = false;

	return {
		name: "help-content",
		configResolved(config) {
			isBuild = config.command === "build";
		},
		buildStart() {
			if (!isBuild) return;
			const { errors } = modules.get();
			if (errors.length) this.error(`Hilfeinhalte fehlerhaft (npm run help:validate):\n${errors.join("\n")}`);
		},
		resolveId(id) {
			if (id === PREFIX || id.startsWith(`${PREFIX}/`)) return `\0${id}`;
			return undefined;
		},
		load(id) {
			return modules.load(id);
		},
		configureServer(server) {
			const report = () => {
				try {
					const { errors, warnings } = modules.get();
					[...errors, ...warnings].forEach((msg: string) => server.config.logger.warn(`[help-content] ${msg}`));
				} catch (error) {
					// Dateien können zwischen Auflisten und Lesen verschwinden (git checkout); der nächste Wechsel meldet erneut
					modules.clear();
					server.config.logger.warn(`[help-content] Inhalte nicht lesbar: ${String(error)}`);
				}
			};
			report();
			server.watcher.add(contentDir);
			const onChange = (file: string) => {
				if (!file.startsWith(contentDir)) return;
				modules.clear();
				for (const mod of server.moduleGraph.idToModuleMap.values()) {
					if (mod.id?.startsWith(RESOLVED_PREFIX)) server.moduleGraph.invalidateModule(mod);
				}
				report();
				server.ws.send({ type: "full-reload" });
			};
			server.watcher.on("change", onChange);
			server.watcher.on("add", onChange);
			server.watcher.on("unlink", onChange);
		},
	};
};

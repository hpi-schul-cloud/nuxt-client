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
 * Code of the virtual modules. Exported for tests.
 *
 *   virtual:help-content                  languages, each as a lazy import of its index
 *   virtual:help-content/<sprache>        index: topics, start page, troubleshooters, contexts and per unit title,
 *                                         summary, sections, short texts, filter fields – without full text and HTML.
 *                                         If a translation is missing, the German unit is used (lang: "de").
 *   virtual:help-content/<sprache>/search plain text per unit (for the search) plus text of the ::: tenant blocks
 *   virtual:help-content/<sprache>/unit/<id>  HTML of a unit and its images
 *
 * Each module becomes its own chunk: the browser loads only the user's language, the search texts only on
 * the first search and a unit (with its images) only when it is shown. Other languages are
 * never loaded; an untranslated unit points to the chunk of the German version.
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
			// own keys only: "/help/articles/constructor" is "not found", not a TypeError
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

	/** Code for a resolved ID, or undefined if it is not ours */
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
 * Makes content/help/** available as incrementally loaded virtual modules (see createHelpContentModules).
 * In the dev server, content changes trigger a reload; validation messages appear in the terminal.
 * In the build, a content error aborts the build.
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
					// Files can disappear between listing and reading (git checkout); the next change reports again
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

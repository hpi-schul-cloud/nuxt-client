import { loadHelpIndex } from "./help-content.loader";
import { isHelpAvailable } from "./help-features";
import { extractPart, filterTenantBlocks, isShortText, removeSections } from "./help-html";
import { HelpRepository, isForTenant } from "./help-repository";
import { createHelpSearch, type HelpSearch } from "./help-search";
import { useHelpTelemetry } from "./help-telemetry";
import {
	HELP_TENANTS,
	type HelpAudience,
	type HelpContextForm,
	type HelpContextTarget,
	type HelpIndex,
	type HelpSearchHit,
	type HelpTenant,
	type HelpUnit,
} from "./types";
import { useAppStore, useSchoolStore } from "@data-app";
import { useEnvStore } from "@data-env";
import { defineStore } from "pinia";
import { computed, reactive, ref, shallowRef } from "vue";

/** role of the logged-in person → audience of the help. School management is not a platform role and is chosen. */
export const audienceForRoles = (roles: readonly string[]): HelpAudience => {
	if (roles.includes("administrator") || roles.includes("superhero")) return "admins";
	if (roles.includes("teacher")) return "lehrende";
	if (roles.includes("student")) return "lernende";
	return "alle";
};

export const useHelpCenterStore = defineStore("helpCenterStore", () => {
	/** index of the current language: topics, home page, troubleshooters, contexts and units without text */
	const index = shallowRef<HelpIndex | null>(null);
	const isLoading = ref(false);
	const error = ref<unknown>(null);
	const searchEngine = shallowRef<HelpSearch | null>(null);
	/** unit → HTML, filled on opening; without prototype, so that IDs like "constructor" are simply unknown */
	const unitHtml = reactive<Record<string, string>>(Object.create(null));
	const unitErrors = reactive(new Set<string>());
	let pending: Promise<void> | null = null;
	let pendingFor: string | null = null;
	let loadedFor: string | null = null;
	let pendingSearch: Promise<void> | null = null;
	const pendingUnits = new Map<string, Promise<void>>();

	const locale = computed<string>(() => (useAppStore().locale as string | undefined) ?? "de");

	/** loads the index for the UI language; can be called multiple times */
	const ensureLoaded = async (): Promise<void> => {
		const loc = locale.value;
		if (index.value && loadedFor === loc) return;
		if (pending && pendingFor === loc) return pending;
		pendingFor = loc;
		pending = (async () => {
			isLoading.value = true;
			try {
				const next = await loadHelpIndex(loc);
				if (pendingFor !== loc) return; // language has changed in the meantime
				// different language: discard what was loaded for the previous one
				searchEngine.value = null;
				pendingSearch = null;
				Object.keys(unitHtml).forEach((id) => delete unitHtml[id]);
				unitErrors.clear();
				index.value = next;
				loadedFor = loc;
				error.value = null;
			} catch (e) {
				error.value = e;
			} finally {
				if (pendingFor === loc) {
					isLoading.value = false;
					pending = null;
				}
			}
		})();
		return pending;
	};

	/** instance of this installation (SC_THEME); without a known instance everything is visible */
	const tenant = computed<HelpTenant | undefined>(() => {
		const theme = (useEnvStore().env.SC_THEME as string | undefined)?.toLowerCase();
		return (HELP_TENANTS as readonly string[]).includes(theme ?? "") ? (theme as HelpTenant) : undefined;
	});

	/** server flags and school features decide which help appears (features.yml) */
	const isAvailable = (requires: readonly string[] | undefined): boolean => {
		if (!requires?.length) return true;
		const app = useAppStore();
		const school = useSchoolStore();
		return isHelpAvailable(requires, {
			flags: useEnvStore().env as unknown as Record<string, unknown>,
			schoolFeatures: app.isLoggedIn && school.schoolDetails ? school.schoolFeatures : undefined,
			canEnableSchoolFeatures: (app.userRoles as string[]).some((r) => r === "administrator" || r === "superhero"),
		});
	};

	/** only what applies here: own instance, enabled features */
	const repo = computed<HelpRepository | null>(() =>
		index.value
			? new HelpRepository(
					index.value,
					(u) => isForTenant(u.tenants, tenant.value) && isAvailable(u.requires),
					(t) => isAvailable(t.requires)
				)
			: null
	);

	const hiddenSections = (unit: HelpUnit): string[] =>
		Object.entries(unit.section_requires ?? {})
			.filter(([, requires]) => !isAvailable(requires))
			.map(([id]) => id);

	// ---------- Audience

	const userAudience = computed<HelpAudience>(() => audienceForRoles(useAppStore().userRoles as string[]));
	/** chosen audience; without a choice the user's own role (not logged in: „alle“) */
	const chosenAudience = ref<HelpAudience | null>(null);
	const audience = computed<HelpAudience>(() => chosenAudience.value ?? userAudience.value);
	const setAudience = (next: HelpAudience) => {
		if (next === audience.value) return;
		chosenAudience.value = next;
		telemetry.track({ name: "help_audience_change", audience: next });
	};

	// ---------- Search

	/** loads the search texts and builds the index – only when someone searches */
	const ensureSearch = async (): Promise<void> => {
		await ensureLoaded();
		const current = index.value;
		if (!current || searchEngine.value) return;
		pendingSearch ??= current
			.loadSearchTexts()
			.then(({ texts, tenantTexts }) => {
				if (index.value !== current || !repo.value) return;
				// append the text of the own instance (without a known instance: all blocks)
				const merged: Record<string, string> = {};
				for (const [id, text] of Object.entries(texts)) {
					const extra = tenantTexts[id];
					const add = extra ? (tenant.value ? (extra[tenant.value] ?? "") : Object.values(extra).join(" ")) : "";
					merged[id] = add ? `${text} ${add}` : text;
				}
				searchEngine.value = createHelpSearch(repo.value, merged, current.locale);
			})
			.catch((e) => {
				error.value = e;
				pendingSearch = null;
			});
		return pendingSearch;
	};
	const isSearchReady = computed(() => searchEngine.value !== null);
	const search = (query: string, opts: { limit?: number; useAudience?: boolean } = {}): HelpSearchHit[] =>
		searchEngine.value?.search(query, {
			audience: opts.useAudience === false ? null : audience.value,
			limit: opts.limit,
		}) ?? [];

	// ---------- Units

	/** loads the HTML (and with it the images) of a unit */
	const loadUnit = async (id: string): Promise<void> => {
		await ensureLoaded();
		const current = index.value;
		const unit = repo.value?.unit(id);
		if (!current || !unit || id in unitHtml) return;
		unitErrors.delete(id);
		if (!pendingUnits.has(id)) {
			pendingUnits.set(
				id,
				current
					.loadUnitHtml(id)
					.then((html) => {
						// blocks of other instances and sections about disabled features never reach the page
						unitHtml[id] = removeSections(filterTenantBlocks(html ?? "", tenant.value), hiddenSections(unit));
					})
					.catch(() => {
						// e.g. chunk cannot be loaded (offline, new version): the page offers „Erneut versuchen“
						unitErrors.add(id);
					})
					.finally(() => pendingUnits.delete(id))
			);
		}
		return pendingUnits.get(id);
	};

	// ---------- Context help

	/** resolve a context point from kontexte.yml; undefined if it does not apply here (instance, feature, unknown) */
	const resolveContext = (key: string): HelpContextTarget | undefined => {
		const entry = index.value?.contexts[key];
		if (!entry) return undefined;
		const [unitId, anchor] = entry.ref.split("#");
		const unit = repo.value?.unit(unitId);
		if (!unit) return undefined;
		if (anchor && hiddenSections(unit).includes(anchor)) return undefined;
		const kind: HelpContextTarget["kind"] = !anchor
			? "unit"
			: anchor === "kurz"
				? "summary"
				: unit.shorts[anchor] !== undefined
					? "short"
					: "section";
		return { key, unit, anchor, kind, form: entry.form };
	};

	/**
	 * content of a context point and how it appears: short texts in the small window, everything with images,
	 * steps or lists in the side panel.
	 */
	const contextContent = async (target: HelpContextTarget): Promise<{ html: string; form: HelpContextForm }> => {
		const decide = (html: string): HelpContextForm => target.form ?? (isShortText(html) ? "fenster" : "seitenleiste");
		if (target.kind === "summary") {
			const html = `<p>${escapeHtml(target.unit.summary)}</p>`;
			return { html, form: target.form ?? "fenster" };
		}
		if (target.kind === "short") {
			const html = filterTenantBlocks(target.unit.shorts[target.anchor as string] ?? "", tenant.value);
			return { html, form: decide(html) };
		}
		await loadUnit(target.unit.id);
		const full = unitHtml[target.unit.id] ?? "";
		if (target.kind === "unit") return { html: full, form: target.form ?? "seitenleiste" };
		const html = extractPart(full, target.anchor as string);
		return { html, form: decide(html) };
	};

	// ---------- Side panel (one for the whole app)

	type PanelState = { open: boolean; unitId?: string; anchor?: string; routeName?: string; pageLabel?: string };
	const panel = reactive<PanelState>({ open: false });
	const openPanel = (state: Omit<PanelState, "open">) => {
		Object.assign(panel, {
			unitId: undefined,
			anchor: undefined,
			routeName: undefined,
			pageLabel: undefined,
			...state,
			open: true,
		});
	};
	const closePanel = () => {
		panel.open = false;
	};

	const telemetry = useHelpTelemetry(() => ({ tenant: tenant.value, audience: audience.value, locale: locale.value }));

	return {
		index,
		repo,
		isLoading,
		error,
		locale,
		tenant,
		audience,
		userAudience,
		setAudience,
		ensureLoaded,
		ensureSearch,
		isSearchReady,
		search,
		unitHtml,
		unitErrors,
		loadUnit,
		resolveContext,
		contextContent,
		panel,
		openPanel,
		closePanel,
		track: telemetry.track,
	};
});

const escapeHtml = (text: string) =>
	text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

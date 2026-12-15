<template>
	<!--
		Seitenleiste neben der Seite: ohne Abdunklung und ohne Fokusfalle, damit die Seite bedienbar bleibt,
		während die Hilfe offen ist. Esc und „Schließen“ schließen sie. Eine für die ganze App (store.panel).
	-->
	<VDialog
		v-model="isOpen"
		class="help-panel-overlay"
		:scrim="false"
		:retain-focus="false"
		persistent
		no-click-animation
		scroll-strategy="none"
		transition="slide-x-reverse-transition"
		:content-props="{ 'aria-label': t('feature.help.panel.title') }"
		data-testid="help-panel"
	>
		<VCard class="help-panel" @keydown.esc.stop="isOpen = false">
			<header class="help-panel__head">
				<VBtn
					v-if="stack.length > (store.panel.unitId ? 1 : 0)"
					:icon="mdiArrowLeft"
					variant="text"
					size="small"
					:aria-label="t('feature.help.panel.back')"
					data-testid="help-panel-back"
					@click="stack.pop()"
				/>
				<VIcon v-else :icon="mdiLifebuoy" color="primary" class="mx-2" />
				<div class="flex-1-1 min-w-0">
					<div class="font-weight-bold text-truncate" :lang="current?.lang">
						{{ current ? current.title : t("feature.help.panel.title") }}
					</div>
					<div v-if="!current && pageLabel" class="text-caption text-medium-emphasis text-truncate">
						{{ t("feature.help.panel.context", { label: pageLabel }) }}
					</div>
				</div>
				<VBtn
					v-if="current"
					:icon="mdiOpenInNew"
					variant="text"
					size="small"
					:to="unitPath(current.id, currentAnchor)"
					:title="t('feature.help.panel.open')"
					:aria-label="t('feature.help.panel.open')"
					data-testid="help-panel-open-page"
				/>
				<VBtn
					:icon="mdiClose"
					variant="text"
					size="small"
					:aria-label="t('feature.help.panel.close')"
					data-testid="help-panel-close"
					@click="isOpen = false"
				/>
			</header>

			<div ref="body" class="help-panel__body">
				<template v-if="current">
					<p class="text-body-2 text-medium-emphasis mb-3" :lang="current.lang">{{ current.summary }}</p>
					<p v-if="current.lang !== store.locale" class="text-caption mb-3 help-panel__fallback">
						{{ t("pages.help.unit.fallback") }}
					</p>
					<HelpUnitContent
						:unit-id="current.id"
						:lang="current.lang"
						compact
						embedded
						@navigate="openUnit"
						@rendered="scrollToAnchor"
					/>
					<div v-if="related.length" class="mt-4">
						<div class="text-caption font-weight-bold mb-1">{{ t("feature.help.panel.more") }}</div>
						<button v-for="r in related" :key="r.id" type="button" class="help-panel__item" @click="openUnit(r.id)">
							<VIcon :icon="TYPE_ICONS[r.type]" size="16" color="primary" class="mt-1" />
							<span>{{ r.title }}</span>
						</button>
					</div>
				</template>
				<template v-else>
					<VTextField
						v-model="query"
						:prepend-inner-icon="mdiMagnify"
						:placeholder="t('feature.help.panel.search')"
						:aria-label="t('feature.help.panel.search')"
						density="compact"
						hide-details
						clearable
						class="mb-3"
						data-testid="help-panel-search"
						@focus="store.ensureSearch()"
					/>
					<div class="text-caption font-weight-bold mb-1">
						{{ isSearching ? t("feature.help.panel.results", { q: query }) : t("feature.help.panel.forPage") }}
					</div>
					<p v-if="!list.length" class="text-body-2 text-medium-emphasis">{{ t("feature.help.panel.none") }}</p>
					<button
						v-for="u in list"
						:key="u.id"
						type="button"
						class="help-panel__item"
						data-testid="help-panel-item"
						@click="openUnit(u.id)"
					>
						<VIcon :icon="TYPE_ICONS[u.type]" size="18" color="primary" class="mt-1" />
						<span>
							<span class="d-block font-weight-bold" :lang="u.lang">{{ u.title }}</span>
							<span class="d-block text-caption text-medium-emphasis" :lang="u.lang">{{ u.summary }}</span>
						</span>
					</button>
					<VBtn
						v-if="!isSearching && !showAll && pageUnits.length > 7"
						variant="text"
						size="small"
						color="primary"
						class="mt-1"
						@click="showAll = true"
					>
						{{ t("feature.help.panel.all", { n: pageUnits.length }) }}
					</VBtn>
				</template>
			</div>

			<footer class="help-panel__foot text-caption">
				<RouterLink :to="HELP_ROUTE" class="mr-4">{{ t("feature.help.panel.home") }}</RouterLink>
				<RouterLink
					:to="contactPath(current?.id)"
					@click="store.track({ name: 'help_contact_open', from_unit: current?.id ?? null })"
				>
					{{ t("feature.help.panel.contact") }}
				</RouterLink>
			</footer>
		</VCard>
	</VDialog>
</template>

<script setup lang="ts">
import { TYPE_ICONS } from "./help-icons";
import { contactPath, HELP_ROUTE, unitPath } from "./help-links";
import HelpUnitContent from "./HelpUnitContent.vue";
import { type HelpUnit, useHelpCenterStore } from "@data-help";
import { mdiArrowLeft, mdiClose, mdiLifebuoy, mdiMagnify, mdiOpenInNew } from "@icons/material";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

/**
 * Seitenleiste der Kontexthilfe. Zeigt eine Einheit (vom Hilfepunkt) oder – ohne Einheit – die Hilfen
 * „passend zu dieser Seite“ (ui_contexts = Routenname) mit Suche. Links in der Einheit öffnen hier weiter.
 */
const { t } = useI18n();
const store = useHelpCenterStore();
const route = useRoute();

const isOpen = computed({
	get: () => store.panel.open,
	set: (v) => (v ? undefined : store.closePanel()),
});

type Entry = { id: string; anchor?: string };
const stack = ref<Entry[]>([]);
const query = ref("");
const showAll = ref(false);
const body = ref<HTMLElement>();

watch(
	() => [store.panel.open, store.panel.unitId, store.panel.anchor] as const,
	([open, unitId, anchor]) => {
		if (!open) return;
		stack.value = unitId ? [{ id: unitId, anchor }] : [];
		query.value = "";
		showAll.value = false;
		void store.ensureLoaded();
	},
	{ immediate: true }
);

const top = computed(() => stack.value[stack.value.length - 1]);
const current = computed<HelpUnit | undefined>(() => (top.value ? store.repo?.unit(top.value.id) : undefined));
const currentAnchor = computed(() => top.value?.anchor);
const related = computed(() => (current.value && store.repo ? store.repo.related(current.value) : []));

const routeName = computed(() => store.panel.routeName ?? String(route.name ?? ""));
const pageLabel = computed(() => store.panel.pageLabel ?? store.index?.ui_contexts[routeName.value]?.label);
const pageUnits = computed(() => store.repo?.forPage(routeName.value, store.audience) ?? []);
const isSearching = computed(() => (query.value ?? "").trim().length >= 2);
const list = computed(() => {
	if (isSearching.value) return store.search(query.value, { limit: 8 }).map((h) => h.unit);
	return showAll.value ? pageUnits.value : pageUnits.value.slice(0, 7);
});

const openUnit = (id: string, anchor?: string) => {
	const unit = store.repo?.unit(id);
	if (!unit) return;
	stack.value.push({ id, anchor });
	store.track({ name: "help_unit_view", unit: id, topic: unit.topic, surface: "panel", lang: unit.lang });
	body.value?.scrollTo({ top: 0 });
};

const scrollToAnchor = async () => {
	const anchor = currentAnchor.value;
	if (!anchor) return;
	await nextTick();
	const el = body.value?.querySelector<HTMLElement>(`[id="${CSS.escape(anchor)}"]`);
	if (!el) return;
	el.scrollIntoView({ block: "start" });
	el.setAttribute("tabindex", "-1");
	el.focus({ preventScroll: true });
};
</script>

<style lang="scss" scoped>
.help-panel {
	display: flex;
	flex-direction: column;
	height: 100%;
	border-radius: 0 !important;
	border-left: 1px solid rgba(var(--v-theme-on-surface), 0.12);
}

.help-panel__head {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 8px 6px 8px 8px;
	border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}

.help-panel__body {
	flex: 1 1 auto;
	overflow-y: auto;
	padding: 14px 16px;
	overscroll-behavior: contain;
}

.help-panel__foot {
	padding: 10px 16px;
	border-top: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}

.help-panel__item {
	display: flex;
	gap: 10px;
	width: 100%;
	text-align: left;
	padding: 8px;
	border-radius: 8px;
	background: none;
	border: 0;
	color: inherit;
	font: inherit;
	cursor: pointer;

	&:hover,
	&:focus-visible {
		background: rgb(var(--v-theme-primary-lighten));
	}
}

.help-panel__fallback {
	padding: 6px 10px;
	border-radius: 6px;
	background: rgb(var(--v-theme-primary-lighten));
}
</style>

<style lang="scss">
// der Dialoginhalt wird teleportiert, daher nicht scoped
.help-panel-overlay > .v-overlay__content {
	position: fixed;
	top: var(--topbar-height, 64px);
	right: 0;
	bottom: 0;
	margin: 0 !important;
	width: min(420px, 100vw) !important;
	max-width: 100vw !important;
	max-height: none !important;
	height: auto;
	box-shadow: -8px 0 24px rgba(0, 0, 0, 0.12);
}
</style>

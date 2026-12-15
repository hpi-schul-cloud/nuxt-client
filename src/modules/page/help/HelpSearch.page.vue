<template>
	<HelpFrame
		:breadcrumbs="breadcrumbs"
		:with-search="false"
		:title="t('pages.help.search.title')"
		testid="help-search-page"
	>
		<h1 class="text-h4 font-weight-bold mb-4">{{ t("pages.help.search.title") }}</h1>
		<VTextField
			v-model="query"
			:prepend-inner-icon="mdiMagnify"
			:label="t('pages.help.search.label')"
			autofocus
			clearable
			hide-details
			bg-color="surface"
			class="mb-4 help-search-page__field"
			data-testid="help-search-page-input"
			@focus="store.ensureSearch()"
		/>
		<HelpAudiencePicker :label="t('pages.help.audience.preferred')" class="mb-4" />
		<div v-if="hits.length" class="d-flex flex-wrap ga-2 mb-6" data-testid="help-search-types">
			<VChip :variant="!type ? 'flat' : 'outlined'" :color="!type ? 'primary' : undefined" @click="type = null">
				{{ t("pages.help.search.all", { n: hits.length }) }}
			</VChip>
			<template v-for="tp in HELP_UNIT_TYPES" :key="tp">
				<VChip
					v-if="typeCounts[tp]"
					:variant="type === tp ? 'flat' : 'outlined'"
					:color="type === tp ? 'primary' : undefined"
					:prepend-icon="TYPE_ICONS[tp]"
					@click="type = tp"
				>
					{{ t(`pages.help.type.${tp}.group`) }} ({{ typeCounts[tp] }})
				</VChip>
			</template>
		</div>
		<p v-if="trimmed.length >= 2 && !store.isSearchReady" class="text-medium-emphasis">
			{{ t("pages.help.search.preparing") }}
		</p>
		<p v-else-if="trimmed.length >= 2 && !hits.length" class="text-medium-emphasis" data-testid="help-search-none">
			{{ t("pages.help.search.none.before", { q: trimmed }) }}
			<RouterLink :to="CONTACT_PATH">{{ t("pages.help.search.none.link") }}</RouterLink>.
		</p>
		<ul class="help-hits">
			<li v-for="(h, i) in filtered" :key="h.unit.id">
				<RouterLink
					:to="unitPath(h.unit.id, h.section?.id)"
					class="help-hit"
					data-testid="help-search-page-hit"
					@click="onClick(h.unit.id, i)"
				>
					<span class="help-hit__meta text-caption text-medium-emphasis">
						<VIcon :icon="TYPE_ICONS[h.unit.type]" size="16" />
						{{ t(`pages.help.type.${h.unit.type}`) }} · {{ store.repo?.topic(h.unit.topic)?.title }}
						<template v-if="h.section">
							· {{ t("pages.help.searchbox.section", { section: h.section.text }) }}</template
						>
					</span>
					<span class="help-hit__title" :lang="h.unit.lang">{{ h.unit.title }}</span>
					<span class="text-body-2 text-medium-emphasis" :lang="h.unit.lang">{{ h.unit.summary }}</span>
				</RouterLink>
			</li>
		</ul>
	</HelpFrame>
</template>

<script setup lang="ts">
import { useHelpAudienceQuery } from "./help-page.composable";
import HelpAudiencePicker from "./HelpAudiencePicker.vue";
import HelpFrame from "./HelpFrame.vue";
import { HELP_UNIT_TYPES, type HelpUnitType, useHelpCenterStore } from "@data-help";
import { CONTACT_PATH, HELP_ROUTE, TYPE_ICONS, unitPath } from "@feature-help";
import { mdiMagnify } from "@icons/material";
import type { Breadcrumb } from "@ui-layout";
import { refDebounced } from "@vueuse/core";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

/** Alle Treffer zu einer Suche, filterbar nach Typ. Suchbegriff steht als ?q= in der Adresse. */
const { t } = useI18n();
const store = useHelpCenterStore();
const route = useRoute();
const router = useRouter();
useHelpAudienceQuery();

const query = ref(typeof route.query.q === "string" ? route.query.q : "");
const trimmed = computed(() => (query.value ?? "").trim());
const debounced = refDebounced(trimmed, 300);
watch(debounced, (q) => void router.replace({ query: { ...route.query, q: q || undefined } }));
watch(
	() => route.query.q,
	(q) => {
		if (typeof q === "string" && q !== trimmed.value) query.value = q;
	}
);

const type = ref<HelpUnitType | null>(null);
const hits = computed(() => (trimmed.value.length >= 2 ? store.search(trimmed.value, { limit: 60 }) : []));
const filtered = computed(() => hits.value.filter((h) => !type.value || h.unit.type === type.value));
const typeCounts = computed(() => {
	const m: Partial<Record<HelpUnitType, number>> = {};
	for (const h of hits.value) m[h.unit.type] = (m[h.unit.type] ?? 0) + 1;
	return m;
});

const onClick = (unit: string, index: number) =>
	store.track({ name: "help_search_result_click", unit, rank: index + 1, surface: "page" });

watch([debounced, () => store.isSearchReady], ([q, ready]) => {
	if (!ready || q.length < 2) return;
	store.track({ name: "help_search", query_length: q.length, results: hits.value.length, surface: "page" });
	if (!hits.value.length) store.track({ name: "help_search_no_result", query: q.toLowerCase(), surface: "page" });
});

onMounted(() => void store.ensureSearch());

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: HELP_ROUTE },
	{ title: t("pages.help.search.title"), disabled: true },
]);
</script>

<style lang="scss" scoped>
.help-search-page__field {
	max-width: 720px;
}

.help-hits {
	list-style: none;
	padding: 0;
	margin: 0;
	max-width: 860px;
}

.help-hit {
	display: flex;
	flex-direction: column;
	gap: 2px;
	padding: 12px 2px;
	border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
	text-decoration: none;
	color: rgb(var(--v-theme-on-surface));

	&:hover .help-hit__title {
		color: rgb(var(--v-theme-primary));
		text-decoration: underline;
	}
}

.help-hit__meta {
	display: flex;
	align-items: center;
	gap: 6px;
}

.help-hit__title {
	font-weight: 700;
	font-size: 1.05rem;
}
</style>

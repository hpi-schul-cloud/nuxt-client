<template>
	<HelpFrame :breadcrumbs="breadcrumbs" :title="topic?.title" width="text" testid="help-topic-page">
		<template v-if="topic">
			<header class="mb-5">
				<h1 class="help-topic-title d-flex align-center ga-3" data-testid="help-topic-title">
					<VIcon :icon="helpIcon(topic.icon)" size="32" color="primary" />
					{{ isFirstSteps ? t("pages.help.firstSteps.title") : topic.title }}
				</h1>
				<p class="text-medium-emphasis mb-0">
					{{ isFirstSteps ? t("pages.help.firstSteps.text") : topic.description }}
				</p>
			</header>

			<!-- Platz für den Rundgang (FEATURE_HELP_TOUR_ENABLED), knüpft an die Ersten Schritte an -->
			<HelpTourEntry v-if="isFirstSteps" class="mb-6" />

			<div class="help-toolbar">
				<VTextField
					v-if="!isFirstSteps"
					v-model="filter"
					:prepend-inner-icon="mdiFilterVariant"
					:placeholder="t('pages.help.topic.filter.placeholder', { title: topic.title })"
					:aria-label="t('pages.help.topic.filter.aria', { title: topic.title })"
					hide-details
					clearable
					density="compact"
					class="help-toolbar__filter"
					data-testid="help-topic-filter"
				/>
				<HelpAudiencePicker />
				<VChip
					v-if="hidden > 0 && !showAll"
					variant="text"
					:prepend-icon="mdiFilterVariant"
					data-testid="help-topic-show-all"
					@click="showAll = true"
				>
					{{ t("pages.help.topic.hidden", { count: hidden }) }}
				</VChip>
				<VChip v-if="showAll && store.audience !== 'alle'" variant="text" @click="showAll = false">
					{{ t("pages.help.topic.onlyFitting") }}
				</VChip>
			</div>

			<p v-if="!groups.length" class="text-medium-emphasis" data-testid="help-topic-empty">
				{{ t("pages.help.topic.empty") }}
				<RouterLink :to="HELP_ROUTE">{{ t("pages.help.topic.empty.link") }}</RouterLink>
			</p>
			<section v-for="g in groups" :key="g.type" class="help-unit-group" data-testid="help-unit-group">
				<h2 class="help-unit-group__title">
					{{ t(`pages.help.type.${g.type}.group`) }}
					<span class="text-medium-emphasis font-weight-regular">({{ g.units.length }})</span>
				</h2>
				<ul class="help-unit-list">
					<li v-for="u in g.units" :key="u.id">
						<RouterLink :to="unitPath(u.id)" class="help-unit-row" data-testid="help-unit-link">
							<span class="help-unit-row__text">
								<span class="help-unit-row__title" :lang="u.lang">{{ u.title }}</span>
								<span class="help-unit-row__summary" :lang="u.lang">{{ u.summary }}</span>
							</span>
							<VIcon :icon="mdiChevronRight" size="20" class="help-unit-row__chevron" />
						</RouterLink>
					</li>
				</ul>
			</section>
		</template>
		<HelpNotFound v-else />
	</HelpFrame>
</template>

<script setup lang="ts">
import { useHelpAudienceQuery } from "./help-page.composable";
import HelpAudiencePicker from "./HelpAudiencePicker.vue";
import HelpFrame from "./HelpFrame.vue";
import HelpNotFound from "./HelpNotFound.vue";
import { useHelpCenterStore } from "@data-help";
import { HELP_ROUTE, helpIcon, HelpTourEntry, unitPath } from "@feature-help";
import { mdiChevronRight, mdiFilterVariant } from "@icons/material";
import type { Breadcrumb } from "@ui-layout";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

/** Thema: Einheiten nach Typ gruppiert, eine Spalte, Filter im Thema. „Erste Schritte“ ist das Thema `einstieg`. */
const props = defineProps<{ topicId: string }>();
const { t } = useI18n();
const store = useHelpCenterStore();
useHelpAudienceQuery();

const topic = computed(() => store.repo?.topic(props.topicId));
const isFirstSteps = computed(() => props.topicId === "einstieg");
const showAll = ref(false);
const filter = ref("");
watch(
	() => props.topicId,
	() => {
		showAll.value = false;
		filter.value = "";
	}
);

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Filtern ist schneller als Scrollen: große Themen haben 20+ Anleitungen */
const groups = computed(() => {
	const repo = store.repo;
	if (!repo) return [];
	const f = norm((filter.value ?? "").trim());
	return repo
		.grouped(props.topicId, showAll.value ? null : store.audience)
		.map((g) => ({
			...g,
			units: f ? g.units.filter((u) => norm(`${u.title} ${u.summary} ${u.keywords.join(" ")}`).includes(f)) : g.units,
		}))
		.filter((g) => g.units.length);
});
const total = computed(() => groups.value.reduce((n, g) => n + g.units.length, 0));
const hidden = computed(() =>
	filter.value ? 0 : (store.repo?.list({ topic: props.topicId }).length ?? 0) - total.value
);

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: HELP_ROUTE },
	{ title: isFirstSteps.value ? t("pages.help.firstSteps.title") : (topic.value?.title ?? ""), disabled: true },
]);
</script>

<style lang="scss" scoped>
.help-topic-title {
	font-size: clamp(1.75rem, 3vw, 2.2rem);
	margin-bottom: 4px;
}

.help-toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 12px 24px;
	margin-bottom: 28px;
}

.help-toolbar__filter {
	flex: 0 1 320px;
}

.help-unit-group {
	margin-bottom: 36px;
}

.help-unit-group__title {
	font-size: 1.2rem;
	font-weight: 700;
	padding-bottom: 8px;
	border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.25);
}

.help-unit-list {
	list-style: none;
	padding: 0;
	margin: 0;
}

.help-unit-row {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 12px 2px;
	border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
	text-decoration: none;
	color: rgb(var(--v-theme-on-surface));

	&:hover .help-unit-row__title,
	&:hover .help-unit-row__chevron {
		color: rgb(var(--v-theme-primary));
	}

	&:hover .help-unit-row__chevron {
		transform: translateX(3px);
	}
}

.help-unit-row__text {
	flex: 1;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 2px;
}

.help-unit-row__title {
	font-weight: 700;
	font-size: 1.02rem;
}

.help-unit-row__summary {
	font-size: 0.9rem;
	color: rgba(var(--v-theme-on-surface), 0.72);
	display: -webkit-box;
	-webkit-line-clamp: 2;
	line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
}

.help-unit-row__chevron {
	color: rgba(var(--v-theme-on-surface), 0.35);
	transition:
		transform 0.15s ease,
		color 0.15s ease;
}
</style>

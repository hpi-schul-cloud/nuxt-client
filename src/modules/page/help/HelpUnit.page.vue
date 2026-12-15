<template>
	<HelpFrame :breadcrumbs="breadcrumbs" :title="unit?.title" testid="help-unit-page">
		<div v-if="unit && topic" class="help-unit-layout">
			<aside class="help-unit-nav d-none d-lg-block" :aria-label="t('pages.help.unit.nav.aria')">
				<RouterLink
					:to="topicPath(topic.id)"
					class="d-flex align-center ga-2 mb-3 font-weight-bold help-unit-nav__topic"
				>
					<VIcon :icon="helpIcon(topic.icon)" size="20" color="primary" /> {{ topic.title }}
				</RouterLink>
				<nav>
					<RouterLink
						v-for="s in siblings"
						:key="s.id"
						:to="unitPath(s.id)"
						class="help-unit-nav__item"
						:class="{ 'help-unit-nav__item--current': s.id === unit.id }"
						:aria-current="s.id === unit.id ? 'page' : undefined"
					>
						<span :lang="s.lang">{{ s.title }}</span>
						<span v-if="s.lang !== store.locale" class="help-lang-badge" :title="t('pages.help.lang.badge')">
							{{ s.lang.toUpperCase() }}
						</span>
					</RouterLink>
				</nav>
			</aside>

			<article class="help-unit-main">
				<!-- was für eine Hilfe, für wen, wie lange: auf einen Blick entscheiden, ob es die richtige Seite ist -->
				<p class="help-meta-line" data-testid="help-unit-meta">
					<span>{{ t(`pages.help.type.${unit.type}`) }}</span>
					<span>{{ t("pages.help.unit.audience", { list: audienceList }) }}</span>
					<span v-if="unit.steps_time">{{ t("pages.help.unit.time", { time: unit.steps_time }) }}</span>
					<span v-if="tenantList">{{ t("pages.help.unit.only", { list: tenantList }) }}</span>
				</p>
				<h1 class="help-unit-title" :lang="unit.lang" data-testid="help-unit-title">{{ unit.title }}</h1>
				<p class="help-unit-lead" :lang="unit.lang">{{ unit.summary }}</p>

				<VAlert
					v-if="unit.lang !== store.locale"
					type="info"
					variant="tonal"
					density="compact"
					class="mb-4"
					:icon="mdiTranslate"
					data-testid="help-unit-fallback"
				>
					{{ t("pages.help.unit.fallback") }}
				</VAlert>
				<VAlert
					v-else-if="unit.stale"
					type="warning"
					variant="tonal"
					density="compact"
					class="mb-4"
					:icon="mdiTranslate"
				>
					{{ t("pages.help.unit.stale") }}
				</VAlert>
				<VAlert
					v-if="unit.prerequisites?.length"
					variant="tonal"
					color="info"
					density="compact"
					class="mb-5"
					:icon="mdiInformationOutline"
				>
					<strong>{{ t("pages.help.unit.prerequisite") }}</strong>
					<span v-for="p in unit.prerequisites" :key="p" v-dompurify-html:richTextNoLinks="p" class="d-block" />
				</VAlert>

				<HelpUnitContent :unit-id="unit.id" :lang="unit.lang" @rendered="onRendered" />

				<VCard variant="flat" class="help-feedback pa-4 mt-8" data-testid="help-feedback">
					<div v-if="!feedback" class="d-flex flex-wrap align-center ga-3">
						<span class="font-weight-bold">{{ t("pages.help.unit.feedback.question") }}</span>
						<VBtn variant="outlined" :prepend-icon="mdiThumbUpOutline" @click="giveFeedback(true)">
							{{ t("pages.help.unit.feedback.yes") }}
						</VBtn>
						<VBtn variant="outlined" :prepend-icon="mdiThumbDownOutline" @click="giveFeedback(false)">
							{{ t("pages.help.unit.feedback.no") }}
						</VBtn>
						<VSpacer />
						<VBtn variant="text" size="small" :prepend-icon="copied ? mdiCheck : mdiLinkVariant" @click="copyLink">
							{{ copied ? t("pages.help.unit.link.copied") : t("pages.help.unit.link.copy") }}
						</VBtn>
					</div>
					<div v-else-if="feedback === 'yes'" class="d-flex align-center ga-2">
						<VIcon :icon="mdiCheckCircleOutline" color="success" /> {{ t("pages.help.unit.feedback.thanks") }}
					</div>
					<div v-else>
						<p class="mb-2">{{ t("pages.help.unit.feedback.sorry") }}</p>
						<VBtn
							color="primary"
							:to="contactPath(unit.id)"
							:prepend-icon="mdiEmailOutline"
							@click="store.track({ name: 'help_contact_open', from_unit: unit.id })"
						>
							{{ t("pages.help.unit.contact") }}
						</VBtn>
					</div>
				</VCard>

				<section v-if="further.length" class="mt-8" aria-labelledby="help-further" data-testid="help-further">
					<h2 id="help-further" class="text-h6 font-weight-bold mb-2">{{ t("pages.help.unit.further") }}</h2>
					<ul class="help-further">
						<li v-for="r in further" :key="r.id">
							<RouterLink :to="unitPath(r.id)" class="help-further__link">
								<span class="font-weight-bold" :lang="r.lang">{{ r.title }}</span>
								<span class="text-body-2 text-medium-emphasis" :lang="r.lang">{{ r.summary }}</span>
							</RouterLink>
						</li>
					</ul>
				</section>

				<!-- nur für Redaktion und Entwicklung: Status, Anker für Links und Kontexthilfe -->
				<details class="help-editor mt-8 text-body-2" data-testid="help-editor">
					<summary>{{ t("pages.help.editor.summary") }}</summary>
					<dl>
						<dt>ID</dt>
						<dd>
							<code>{{ unit.id }}</code>
						</dd>
						<dt>{{ t("pages.help.editor.status") }}</dt>
						<dd>{{ t(`pages.help.editor.status.${unit.status}`) }}</dd>
						<dt>{{ t("pages.help.editor.language") }}</dt>
						<dd>{{ unit.lang.toUpperCase() }}</dd>
						<dt>{{ t("pages.help.editor.contexts") }}</dt>
						<dd>{{ contexts || "–" }}</dd>
						<dt>{{ t("pages.help.editor.updated") }}</dt>
						<dd>
							{{
								t("pages.help.editor.updated.value", {
									date: unit.updated,
									words: unit.words,
									sections: unit.headings.length,
								})
							}}
						</dd>
						<template v-if="anchors.length">
							<dt>{{ t("pages.help.editor.anchors") }}</dt>
							<dd>
								<code v-for="a in anchors" :key="a" class="mr-2">{{ unit.id }}#{{ a }}</code>
							</dd>
						</template>
					</dl>
				</details>
			</article>

			<aside
				v-if="unit.headings.length > 1"
				class="help-unit-toc d-none d-xl-block"
				:aria-label="t('pages.help.unit.toc')"
			>
				<div class="text-caption font-weight-bold mb-2">{{ t("pages.help.unit.toc") }}</div>
				<RouterLink
					v-for="h in unit.headings"
					:key="h.id"
					:to="unitPath(unit.id, h.id)"
					class="help-unit-nav__item"
					:style="{ paddingLeft: `${(h.level - 2) * 12 + 10}px` }"
				>
					{{ h.text }}
				</RouterLink>
			</aside>
		</div>
		<HelpNotFound v-else />
	</HelpFrame>
</template>

<script setup lang="ts">
import HelpFrame from "./HelpFrame.vue";
import HelpNotFound from "./HelpNotFound.vue";
import { useHelpCenterStore } from "@data-help";
import { contactPath, HELP_ROUTE, helpIcon, HelpUnitContent, topicPath, unitPath } from "@feature-help";
import {
	mdiCheck,
	mdiCheckCircleOutline,
	mdiEmailOutline,
	mdiInformationOutline,
	mdiLinkVariant,
	mdiThumbDownOutline,
	mdiThumbUpOutline,
	mdiTranslate,
} from "@icons/material";
import type { Breadcrumb } from "@ui-layout";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

const props = defineProps<{ unitId: string }>();
const { t } = useI18n();
const store = useHelpCenterStore();
const route = useRoute();

const unit = computed(() => store.repo?.unit(props.unitId));
const topic = computed(() => (unit.value ? store.repo?.topic(unit.value.topic) : undefined));
const siblings = computed(() => (unit.value ? (store.repo?.list({ topic: unit.value.topic }) ?? []) : []));
const audienceList = computed(() => unit.value?.audience.map((a) => t(`pages.help.audience.${a}`)).join(", ") ?? "");
const tenantList = computed(() =>
	(unit.value?.tenants ?? [])
		.filter((x) => x !== "all")
		.map((x) => t(`pages.help.tenant.${x}`))
		.join(", ")
);
const contexts = computed(() =>
	(unit.value?.ui_contexts ?? [])
		.map((c) => store.index?.ui_contexts[c]?.label)
		.filter(Boolean)
		.join(" · ")
);
const anchors = computed(() =>
	unit.value ? [...unit.value.headings.map((h) => h.id), ...Object.keys(unit.value.shorts)] : []
);

/**
 * eine Liste: redaktionelle Querverweise zuerst, dann ähnliche Einheiten desselben Themas (gemeinsame Schlagworte,
 * passende Rolle) – höchstens 4. Ohne Suche, damit eine Einheit nicht die Suchtexte nachlädt.
 */
const further = computed(() => {
	const u = unit.value;
	const repo = store.repo;
	if (!u || !repo) return [];
	const related = repo.related(u);
	const exclude = new Set([u.id, ...related.map((r) => r.id)]);
	const words = new Set(u.keywords.map((k) => k.toLowerCase()));
	const similar = repo
		.list({ topic: u.topic, audience: store.audience })
		.filter((x) => !exclude.has(x.id))
		.map((x) => ({ x, score: x.keywords.filter((k) => words.has(k.toLowerCase())).length }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.map(({ x }) => x);
	return [...related, ...similar].slice(0, 4);
});

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: HELP_ROUTE },
	...(topic.value ? [{ title: topic.value.title, to: topicPath(topic.value.id) }] : []),
	{ title: unit.value?.title ?? "", disabled: true },
]);

const feedback = ref<"yes" | "no" | null>(null);
const giveFeedback = (helpful: boolean) => {
	feedback.value = helpful ? "yes" : "no";
	if (unit.value) store.track({ name: "help_feedback", unit: unit.value.id, helpful });
};

const copied = ref(false);
const copyLink = async () => {
	try {
		await navigator.clipboard.writeText(location.href);
		copied.value = true;
		setTimeout(() => (copied.value = false), 2000);
	} catch {
		// Zwischenablage nicht verfügbar
	}
};

/** Abschnitt anspringen (#anker), sobald das HTML da ist */
const scrollToAnchor = (smooth: boolean) => {
	const id = decodeURIComponent(route.hash.replace(/^#/, ""));
	if (!id) return;
	const el = document.getElementById(id);
	if (!el) return;
	el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
	el.setAttribute("tabindex", "-1");
	el.focus({ preventScroll: true });
};
const isRendered = ref(false);
const onRendered = () => {
	scrollToAnchor(false);
	isRendered.value = true;
};
watch(
	() => route.hash,
	() => nextTick(() => scrollToAnchor(isRendered.value))
);

watch(
	unit,
	(u, before) => {
		if (!u || u.id === before?.id) return;
		feedback.value = null;
		isRendered.value = false;
		store.track({ name: "help_unit_view", unit: u.id, topic: u.topic, surface: "page", lang: u.lang });
	},
	{ immediate: true }
);
</script>

<style lang="scss" scoped>
.help-unit-layout {
	display: grid;
	grid-template-columns: 240px minmax(0, 1fr);
	gap: 40px;
	align-items: start;
}

@media (min-width: 1920px) {
	.help-unit-layout {
		grid-template-columns: 240px minmax(0, 1fr) 200px;
	}
}

@media (max-width: 1279px) {
	.help-unit-layout {
		grid-template-columns: minmax(0, 1fr);
	}
}

.help-unit-main {
	max-width: calc(var(--content-max-width) + 40px);
}

.help-unit-title {
	font-size: clamp(1.75rem, 3vw, var(--heading-1));
	line-height: 1.12;
	margin-bottom: 8px;
}

.help-unit-lead {
	font-size: 1.2rem;
	color: rgba(var(--v-theme-on-surface), 0.8);
	margin-bottom: 24px;
	max-width: var(--content-max-width);
}

.help-unit-nav,
.help-unit-toc {
	position: sticky;
	top: 88px;
	max-height: calc(100vh - 110px);
	overflow-y: auto;
	font-size: 0.92rem;
}

.help-unit-nav__topic {
	color: rgb(var(--v-theme-on-surface));
	text-decoration: none;
}

.help-unit-nav__item {
	display: block;
	padding: 6px 10px;
	border-radius: 6px;
	color: rgba(var(--v-theme-on-surface), 0.85);
	text-decoration: none;
	border-left: 2px solid transparent;
	line-height: 1.3;

	&:hover {
		background: rgba(var(--v-theme-on-surface), 0.05);
	}
}

.help-unit-nav__item--current {
	border-left-color: rgb(var(--v-theme-primary));
	background: rgb(var(--v-theme-primary-lighten));
	// dunkler als die Primärfarbe: auf der hellen Fläche reicht deren Kontrast (4,3:1) nicht für WCAG 2.1 AA
	color: color-mix(in srgb, rgb(var(--v-theme-primary)) 82%, black);
	font-weight: 700;
}

.help-meta-line {
	display: flex;
	flex-wrap: wrap;
	gap: 4px 0;
	font-size: 0.9rem;
	color: rgba(var(--v-theme-on-surface), 0.72);
	margin-bottom: 6px;

	span:not(:last-child)::after {
		content: "·";
		margin: 0 8px;
		opacity: 0.6;
	}
}

.help-feedback {
	border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
	max-width: var(--content-max-width);
}

.help-further {
	list-style: none;
	padding: 0;
	margin: 0;
	max-width: var(--content-max-width);
}

.help-further__link {
	display: flex;
	flex-direction: column;
	padding: 10px 0;
	border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
	text-decoration: none;
	color: rgb(var(--v-theme-on-surface));

	&:hover .font-weight-bold {
		color: rgb(var(--v-theme-primary));
		text-decoration: underline;
	}
}

.help-editor summary {
	cursor: pointer;
	color: rgba(var(--v-theme-on-surface), 0.7);
}

.help-editor dl {
	display: grid;
	grid-template-columns: max-content 1fr;
	gap: 4px 16px;
	margin-top: 8px;
}

.help-editor dt {
	font-weight: 700;
}

.help-lang-badge {
	margin-left: 6px;
	padding: 0 5px;
	border: 1px solid rgba(var(--v-theme-on-surface), 0.35);
	border-radius: 4px;
	font-size: 0.68rem;
	font-weight: 700;
}
</style>

<template>
	<HelpFrame :with-search="false" testid="help-center-page">
		<!--
			Startseite. Begründung jedes Elements: docs/help-center.md („Startseite“).
			1. Suche (Hauptaktion) + Rollenwahl (Personalisierung) + „Häufig gesucht“ (Abkürzungen)
			2. Band „Etwas klappt nicht?“: Problemlöser, danach Kontakt (dringender als Stöbern → vor den Themen)
			3. Themen in drei Gruppen nach Absicht, mit Stichworten (Orientierung beim Stöbern)
		-->
		<section class="help-hero" aria-labelledby="help-hero-title">
			<h1 id="help-hero-title" class="help-hero__title" data-testid="help-center-title">
				{{ isDu ? t("pages.help.home.title.du") : t("pages.help.home.title") }}
			</h1>
			<HelpSearchBox
				size="large"
				:autofocus="canAutofocus"
				:placeholder="isDu ? t('pages.help.home.search.placeholder.du') : t('pages.help.home.search.placeholder')"
			/>
			<HelpAudiencePicker center class="mt-4" />
			<nav
				v-if="quickLinks.length"
				class="help-quick"
				:aria-label="t('pages.help.home.quick.aria')"
				data-testid="help-popular"
			>
				<span class="help-quick__label">{{ t("pages.help.home.quick.label") }}</span>
				<RouterLink
					v-for="q in quickLinks"
					:key="q.id"
					:to="unitPath(q.id)"
					class="help-quick__chip"
					data-testid="help-popular-link"
				>
					{{ q.label }}
				</RouterLink>
			</nav>
		</section>

		<section class="help-trouble" aria-labelledby="help-trouble-title" data-testid="help-trouble">
			<div class="help-trouble__head">
				<h2 id="help-trouble-title" class="help-section-title mb-1">{{ t("pages.help.home.trouble.title") }}</h2>
				<p class="text-medium-emphasis mb-0">{{ t("pages.help.home.trouble.text") }}</p>
			</div>
			<div class="help-trouble__guides">
				<RouterLink
					v-for="g in guides"
					:key="g.id"
					:to="guidePath(g.id)"
					class="help-guide"
					data-testid="help-guide-link"
				>
					<VIcon :icon="helpIcon(g.icon ?? 'mdiWrenchOutline')" size="24" class="help-guide__icon" />
					<span class="help-guide__title">{{ g.title }}</span>
					<VIcon :icon="mdiArrowRight" size="18" class="help-guide__icon" />
				</RouterLink>
			</div>
			<p class="help-trouble__contact">
				{{ t("pages.help.home.trouble.contact") }}
				<RouterLink :to="CONTACT_PATH" @click="store.track({ name: 'help_contact_open', from_unit: null })">
					{{ t("pages.help.home.trouble.contact.link") }}
				</RouterLink>
			</p>
		</section>

		<section aria-labelledby="help-topics-title" data-testid="help-topics">
			<h2 id="help-topics-title" class="help-section-title">{{ t("pages.help.home.topics") }}</h2>
			<div class="help-groups">
				<div
					v-for="g in groups"
					:key="g.id"
					class="help-group"
					:class="{ 'help-group--dimmed': g.dimmed }"
					data-testid="help-topic-group"
				>
					<h3 class="help-group__title">{{ g.title }}</h3>
					<p class="help-group__desc">{{ g.description }}</p>
					<ul class="help-topics">
						<li v-for="tp in g.topics" :key="tp.id">
							<RouterLink :to="topicPath(tp.id)" class="help-topic" data-testid="help-topic-link">
								<VIcon :icon="helpIcon(tp.icon)" size="22" class="help-topic__icon" />
								<span>
									<span class="help-topic__title">{{ tp.title }}</span>
									<span class="help-topic__desc">{{ tp.teaser ?? tp.description }}</span>
								</span>
							</RouterLink>
						</li>
					</ul>
				</div>
			</div>
			<p v-if="hasFirstSteps" class="help-first-steps" data-testid="help-first-steps-link">
				{{ t("pages.help.home.firstSteps.text") }}
				<RouterLink :to="topicPath('einstieg')">
					{{ isDu ? t("pages.help.home.firstSteps.link.du") : t("pages.help.home.firstSteps.link") }}
				</RouterLink>
			</p>
		</section>
	</HelpFrame>
</template>

<script setup lang="ts">
import { useHelpAudienceQuery } from "./help-page.composable";
import HelpAudiencePicker from "./HelpAudiencePicker.vue";
import HelpFrame from "./HelpFrame.vue";
import HelpSearchBox from "./HelpSearchBox.vue";
import { type HelpUnit, useHelpCenterStore } from "@data-help";
import { CONTACT_PATH, guidePath, helpIcon, topicPath, unitPath } from "@feature-help";
import { mdiArrowRight } from "@icons/material";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useDisplay } from "vuetify";

const { t } = useI18n();
const store = useHelpCenterStore();
const { mdAndUp } = useDisplay();
useHelpAudienceQuery();

// auf dem Handy würde der Autofokus die Tastatur öffnen und die halbe Seite verdecken
const canAutofocus = computed(() => mdAndUp.value);
const isDu = computed(() => store.audience === "lernende");

/** Vier Abkürzungen (passen in eine Zeile); mit gewählter Rolle steht deren Einstieg vorne */
const quickLinks = computed(() => {
	const repo = store.repo;
	if (!repo) return [];
	const a = store.audience;
	const start = a !== "alle" ? [`erste-schritte-${a}`] : ["plattform-im-ueberblick"];
	const ids = [...start, ...(repo.index.home.top_tasks[a] ?? repo.index.home.top_tasks.alle ?? [])];
	return [...new Set(ids)]
		.map((id) => repo.unit(id))
		.filter((u): u is HelpUnit => !!u)
		.slice(0, 4)
		.map((u) => ({ id: u.id, label: u.title.split(":")[0] }));
});

/** Gruppen, die zur gewählten Rolle passen, bleiben voll sichtbar; die anderen treten zurück (nicht versteckt) */
const groupFits = (groupId: string) => {
	const a = store.audience;
	if (a === "alle" || groupId === "konto") return true;
	if (groupId === "unterricht") return a === "lehrende" || a === "lernende";
	return a === "admins" || a === "schulleitung";
};
const groups = computed(() => {
	const repo = store.repo;
	if (!repo) return [];
	return repo.index.home.topic_groups
		.map((g) => ({
			...g,
			topics: g.topics.map((id) => repo.topic(id)).filter((tp) => !!tp),
			dimmed: !groupFits(g.id),
		}))
		.filter((g) => g.topics.length);
});
const guides = computed(() => store.index?.guides ?? []);
const hasFirstSteps = computed(() => !!store.repo?.topic("einstieg"));
</script>

<style lang="scss" scoped>
// Linkfarbe auf der hellen Primärfläche: Kontrast mind. 4,5:1 (WCAG 2.1 AA), die Primärfarbe selbst erreicht nur 4,3:1
$help-link-on-tint: color-mix(in srgb, rgb(var(--v-theme-primary)) 82%, black);

.help-hero {
	max-width: 720px;
	margin: 0 auto;
	padding: clamp(16px, 4vw, 40px) 0 clamp(24px, 4vw, 36px);
	text-align: center;
}

.help-hero__title {
	font-size: clamp(1.9rem, 4vw, 2.6rem);
	line-height: 1.1;
	margin-bottom: 22px;
}

.help-quick {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	align-items: center;
	gap: 8px;
	margin-top: 18px;
}

.help-quick__label {
	white-space: nowrap;
	font-size: 0.92rem;
	color: rgba(var(--v-theme-on-surface), 0.75);
}

.help-quick__chip {
	flex: none;
	display: inline-flex;
	align-items: center;
	min-height: 36px;
	padding: 4px 14px;
	border-radius: 999px;
	background: rgb(var(--v-theme-primary-lighten));
	color: $help-link-on-tint;
	text-decoration: none;
	font-size: 0.93rem;
	white-space: nowrap;

	&:hover {
		background: rgb(var(--v-theme-primary));
		color: rgb(var(--v-theme-on-primary));
	}
}

.help-section-title {
	font-size: 1.45rem;
	font-weight: 700;
	margin-bottom: 18px;
}

.help-trouble {
	background: rgb(var(--v-theme-primary-lighten));
	border-radius: 12px;
	padding: 24px;
	margin-bottom: 36px;
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
	gap: 16px 32px;
	align-items: center;
}

.help-trouble__guides {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
}

.help-guide {
	display: flex;
	align-items: center;
	gap: 10px;
	min-height: 64px;
	padding: 12px 14px;
	border-radius: 10px;
	background: rgb(var(--v-theme-surface));
	color: rgb(var(--v-theme-on-surface));
	text-decoration: none;
	font-weight: 700;
	border: 1px solid transparent;
	transition: border-color 0.12s ease;

	&:hover {
		border-color: rgb(var(--v-theme-primary));
	}
}

.help-guide__icon {
	color: rgb(var(--v-theme-primary));
	flex: none;
}

.help-guide__title {
	flex: 1;
	line-height: 1.25;
}

.help-trouble__contact {
	grid-column: 2;
	margin: 0;
	font-size: 0.95rem;

	a {
		font-weight: 700;
		color: $help-link-on-tint;
	}
}

.help-groups {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 32px;
	align-items: start;
}

.help-group {
	transition: opacity 0.15s ease;
}

.help-group--dimmed {
	opacity: 0.55;

	&:hover,
	&:focus-within {
		opacity: 1;
	}
}

.help-group__title {
	font-size: 1.05rem;
	font-weight: 700;
	margin-bottom: 2px;
}

.help-group__desc {
	font-size: 0.88rem;
	color: rgba(var(--v-theme-on-surface), 0.7);
	margin-bottom: 8px;
}

.help-topics {
	list-style: none;
	padding: 0;
	margin: 0;
}

.help-topic {
	display: flex;
	gap: 12px;
	align-items: flex-start;
	padding: 10px 8px;
	margin: 0 -8px;
	border-radius: 8px;
	text-decoration: none;
	color: rgb(var(--v-theme-on-surface));

	&:hover {
		background: rgba(var(--v-theme-on-surface), 0.04);
	}

	&:hover .help-topic__title {
		color: rgb(var(--v-theme-primary));
		text-decoration: underline;
	}
}

.help-topic__icon {
	color: rgb(var(--v-theme-primary));
	margin-top: 1px;
	flex: none;
}

.help-topic__title {
	display: block;
	font-weight: 700;
	font-size: 1.02rem;
}

.help-topic__desc {
	display: block;
	font-size: 0.88rem;
	line-height: 1.4;
	color: rgba(var(--v-theme-on-surface), 0.72);
}

.help-first-steps {
	margin: 28px 0 8px;
	font-size: 0.95rem;
	color: rgba(var(--v-theme-on-surface), 0.8);

	a {
		font-weight: 700;
	}
}

@media (max-width: 960px) {
	.help-groups {
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}

	.help-trouble {
		grid-template-columns: minmax(0, 1fr);
	}

	.help-trouble__contact {
		grid-column: 1;
	}
}

@media (max-width: 640px) {
	.help-groups,
	.help-trouble__guides {
		grid-template-columns: minmax(0, 1fr);
	}

	.help-trouble {
		padding: 16px;
	}

	// Chips als eine wischbare Zeile statt drei umbrechender Zeilen
	.help-quick {
		flex-wrap: nowrap;
		justify-content: flex-start;
		overflow-x: auto;
		margin-inline: -16px;
		padding: 2px 16px;
		scrollbar-width: none;
	}
}
</style>

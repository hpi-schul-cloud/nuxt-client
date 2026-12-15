<template>
	<HelpFrame :breadcrumbs="breadcrumbs" :title="guide?.title" width="text" testid="help-guide-page">
		<template v-if="guide">
			<h1 class="text-h4 font-weight-bold mb-1" data-testid="help-guide-title">{{ guide.title }}</h1>
			<p class="text-medium-emphasis mb-6">{{ guide.summary }}</p>

			<ol v-if="path.length" class="help-trail mb-4" :aria-label="t('pages.help.guide.trail.aria')">
				<li v-for="(p, i) in path" :key="i">
					<span class="text-medium-emphasis">{{ guide.nodes[p.node]?.question }}</span>
					<strong>{{ p.label }}</strong>
				</li>
			</ol>

			<VCard v-if="!result && node" variant="flat" class="help-guide-box pa-6" data-testid="help-guide-question">
				<div class="text-caption text-medium-emphasis mb-1">
					{{ t("pages.help.guide.step", { n: path.length + 1 }) }}
				</div>
				<h2 class="text-h5 font-weight-bold mb-2">{{ node.question }}</h2>
				<p v-if="node.text" class="text-medium-emphasis mb-4">{{ node.text }}</p>
				<div class="help-guide-options">
					<VBtn
						v-for="(o, i) in node.options"
						:key="o.label"
						variant="outlined"
						size="large"
						class="help-guide-option"
						data-testid="help-guide-option"
						@click="choose(i)"
					>
						{{ o.label }}
					</VBtn>
				</div>
			</VCard>

			<section v-else-if="result" aria-live="polite" data-testid="help-guide-result">
				<VAlert v-if="result.hint" variant="tonal" color="primary" class="mb-5" :icon="mdiLightbulbOnOutline">
					{{ result.hint }}
				</VAlert>
				<template v-if="first">
					<h2 class="text-h5 font-weight-bold mb-1" :lang="first.lang">{{ first.title }}</h2>
					<p class="text-medium-emphasis mb-4" :lang="first.lang">{{ first.summary }}</p>
					<VAlert
						v-if="first.lang !== store.locale"
						type="info"
						variant="tonal"
						density="compact"
						class="mb-4"
						:icon="mdiTranslate"
					>
						{{ t("pages.help.unit.fallback") }}
					</VAlert>
					<VCard variant="flat" class="help-guide-box pa-5 mb-6">
						<HelpUnitContent :unit-id="first.id" :lang="first.lang" />
					</VCard>
				</template>
				<template v-if="others.length">
					<h3 class="text-h6 font-weight-bold mb-3">{{ t("pages.help.guide.also") }}</h3>
					<ul class="help-guide-also mb-6">
						<li v-for="u in others" :key="u.id">
							<RouterLink :to="unitPath(u.id)">
								<span class="font-weight-bold" :lang="u.lang">{{ u.title }}</span>
								<span class="d-block text-body-2 text-medium-emphasis" :lang="u.lang">{{ u.summary }}</span>
							</RouterLink>
						</li>
					</ul>
				</template>
				<VCard variant="flat" class="help-guide-box pa-4">
					<div class="d-flex flex-wrap align-center ga-3">
						<span class="font-weight-bold">{{ t("pages.help.guide.solved") }}</span>
						<VBtn color="primary" variant="tonal" :to="HELP_ROUTE" @click="solved(true)">
							{{ t("pages.help.guide.solved.yes") }}
						</VBtn>
						<VBtn
							variant="outlined"
							:to="contactPath(first?.id)"
							:prepend-icon="mdiEmailOutline"
							@click="solved(false)"
						>
							{{ t("pages.help.guide.solved.no") }}
						</VBtn>
					</div>
				</VCard>
			</section>

			<div class="d-flex ga-2 mt-5">
				<VBtn v-if="path.length" variant="text" :prepend-icon="mdiArrowLeft" @click="back">{{
					t("pages.help.guide.back")
				}}</VBtn>
				<VBtn v-if="path.length" variant="text" :prepend-icon="mdiHistory" @click="restart">
					{{ t("pages.help.guide.restart") }}
				</VBtn>
			</div>
		</template>
		<HelpNotFound v-else />
	</HelpFrame>
</template>

<script setup lang="ts">
import HelpFrame from "./HelpFrame.vue";
import HelpNotFound from "./HelpNotFound.vue";
import { type HelpGuideOption, type HelpUnit, useHelpCenterStore } from "@data-help";
import { contactPath, HELP_ROUTE, HelpUnitContent, unitPath } from "@feature-help";
import { mdiArrowLeft, mdiEmailOutline, mdiHistory, mdiLightbulbOnOutline, mdiTranslate } from "@icons/material";
import type { Breadcrumb } from "@ui-layout";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

/**
 * Geführter Problemlöser: zwei, drei Fragen führen zu einer Einheit, die direkt angezeigt wird, danach „Problem gelöst?“
 * und erst dann der Support. Die Antworten stehen in der Adresse (?a=0,1): Zurück und geteilte Links funktionieren.
 */
const props = defineProps<{ guideId: string }>();
const { t } = useI18n();
const store = useHelpCenterStore();
const route = useRoute();
const router = useRouter();

const guide = computed(() => store.index?.guides.find((g) => g.id === props.guideId));
const answers = computed(() =>
	String(route.query.a ?? "")
		.split(",")
		.filter((x) => x !== "")
		.map(Number)
);

/** Weg durch den Baum aus den Antworten der Adresse */
const walk = computed(() => {
	const g = guide.value;
	const path: { node: string; label: string }[] = [];
	if (!g) return { path, current: "", result: null as HelpGuideOption | null };
	let current = g.start;
	let result: HelpGuideOption | null = null;
	for (const i of answers.value) {
		const option = g.nodes[current]?.options?.[i];
		if (!option) break;
		path.push({ node: current, label: option.label });
		if (option.next) current = option.next;
		else {
			result = option;
			break;
		}
	}
	return { path, current, result };
});
const path = computed(() => walk.value.path);
const node = computed(() => guide.value?.nodes[walk.value.current]);
const result = computed(() => walk.value.result);
const resultUnits = computed(() =>
	(result.value?.units ?? []).map((id) => store.repo?.unit(id)).filter((u): u is HelpUnit => !!u)
);
const first = computed(() => resultUnits.value[0]);
const others = computed(() => resultUnits.value.slice(1));

const setAnswers = (list: number[]) =>
	router.push({ query: { ...route.query, a: list.length ? list.join(",") : undefined } });
const choose = (i: number) => {
	store.track({ name: "help_guide_answer", guide: props.guideId, node: walk.value.current, option: i });
	void setAnswers([...answers.value.slice(0, path.value.length), i]);
};
const back = () => void setAnswers(answers.value.slice(0, Math.max(0, path.value.length - 1)));
const restart = () => void setAnswers([]);
const solved = (isSolved: boolean) => {
	store.track({ name: "help_guide_solved", guide: props.guideId, solved: isSolved });
	if (!isSolved) store.track({ name: "help_contact_open", from_unit: first.value?.id ?? null });
};

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: HELP_ROUTE },
	{ title: t("pages.help.guide.crumb"), disabled: true },
]);
</script>

<style lang="scss" scoped>
.help-guide-box {
	border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
}

.help-guide-options {
	display: grid;
	gap: 10px;
	grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
}

.help-guide-option {
	justify-content: flex-start;
	text-align: left;
	white-space: normal;
	height: auto !important;
	min-height: 52px;
	padding: 10px 16px;

	:deep(.v-btn__content) {
		white-space: normal;
	}
}

.help-trail {
	list-style: none;
	padding: 0;
	display: flex;
	flex-direction: column;
	gap: 4px;
	font-size: 0.92rem;

	li {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
}

.help-guide-also {
	list-style: none;
	padding: 0;

	a {
		display: block;
		padding: 8px 0;
		border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1);
		text-decoration: none;
		color: rgb(var(--v-theme-on-surface));
	}
}
</style>

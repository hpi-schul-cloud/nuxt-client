<template>
	<DefaultWireframe max-width="full" :breadcrumbs="crumbs" :data-testid="testid">
		<template #header>
			<!-- Unterseiten: Suchfeld immer erreichbar, mittig in eigener Zeile unter den Brotkrumen -->
			<div v-if="withSearch" class="help-frame__search">
				<HelpSearchBox :placeholder="t('pages.help.search.aria')" />
			</div>
			<slot name="header" />
		</template>
		<div class="help-frame" :class="`help-frame--${width}`">
			<VAlert v-if="store.error" type="error" variant="tonal" class="mb-4" data-testid="help-load-error">
				{{ t("pages.help.loadError") }}
				<template #append>
					<VBtn variant="text" @click="store.ensureLoaded()">{{ t("pages.help.retry") }}</VBtn>
				</template>
			</VAlert>
			<VSkeletonLoader v-else-if="!store.repo" type="heading, paragraph, paragraph" class="bg-transparent" />
			<slot v-else />
		</div>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import HelpSearchBox from "./HelpSearchBox.vue";
import { useHelpCenterStore } from "@data-help";
import { type Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";

/** Rahmen aller Hilfeseiten: Wireframe der Plattform, Brotkrumen, Suchfeld auf Unterseiten, Laden und Fehler */
const props = withDefaults(
	defineProps<{
		breadcrumbs?: Breadcrumb[];
		withSearch?: boolean;
		/** Seitentitel im Browser-Tab (ohne „Hilfe“) */
		title?: string;
		width?: "wide" | "text";
		testid?: string;
	}>(),
	{ breadcrumbs: () => [], withSearch: true, title: undefined, width: "wide", testid: undefined }
);

const { t } = useI18n();
const store = useHelpCenterStore();

useTitle(computed(() => (props.title ? `${props.title} – ${t("pages.help.title")}` : t("pages.help.title"))));
onMounted(() => void store.ensureLoaded());

// Die aktuelle Seite wird nicht als „deaktiviert“ gezeichnet: Vuetify dimmt sie auf 60 % (Kontrast 2,4:1, WCAG 2.1 AA verlangt 4,5:1)
const crumbs = computed(() => props.breadcrumbs.map((b) => (b.to || b.href ? b : { ...b, disabled: false })));
</script>

<style lang="scss" scoped>
.help-frame--wide {
	max-width: 1140px;
}

.help-frame--text {
	max-width: 860px;
}

.help-frame__search {
	width: 100%;
	max-width: 560px;
	margin: 4px auto 16px;
}

@media (max-width: 600px) {
	.help-frame__search {
		max-width: none;
	}
}
</style>

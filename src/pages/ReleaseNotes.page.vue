<template>
	<DefaultWireframe
		:headline="t('pages.releaseNotes.title')"
		:breadcrumbs="breadcrumbs"
		data-testid="Release Notes"
		max-width="short"
	>
		<p v-if="isEmpty" data-testid="release-notes-empty">{{ t("pages.releaseNotes.empty") }}</p>
		<VExpansionPanels v-else v-model="openPanels" multiple>
			<VExpansionPanel v-for="release in releases" :key="release.id" :value="release.id">
				<VExpansionPanelTitle>
					<div class="d-flex flex-wrap justify-space-between w-100 ga-2 pr-2">
						<h2 class="text-h4 mb-0">{{ release.name }}</h2>
						<span class="text-medium-emphasis">{{ formatUtc(release.publishedAt, "date") }}</span>
					</div>
				</VExpansionPanelTitle>
				<VExpansionPanelText>
					<RenderHTML class="release-body" :html="renderMarkdown(release.body)" config="markdown" />
				</VExpansionPanelText>
			</VExpansionPanel>
		</VExpansionPanels>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { useSafeAxiosRunner } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import { formatUtc } from "@/utils/date-time.utils";
import { buildPageTitle } from "@/utils/pageTitle";
import { ReleaseApiFactory } from "@api-server";
import { RenderHTML } from "@feature-render-html";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { marked } from "marked";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

// same amount as the legacy page
const RELEASE_LIMIT = 30;

const { t } = useI18n();

useTitle(buildPageTitle(t("pages.releaseNotes.title")));

const breadcrumbs: Breadcrumb[] = [{ title: t("global.sidebar.item.helpSection"), href: "/help" }];

const releasesApi = ReleaseApiFactory(undefined, "/v3", $axios);

const { data: releasesResponse, status } = useSafeAxiosRunner(
	() => releasesApi.releasesControllerGetReleases(0, RELEASE_LIMIT),
	{ onErrorNotifyMessage: t("pages.releaseNotes.loadError") }
);

const releases = computed(() => releasesResponse.value?.data.data ?? []);
const isEmpty = computed(() => status.value === "completed" && releases.value.length === 0);

// like the legacy page, only the latest release is expanded
const openPanels = ref<string[]>([]);
watch(
	releases,
	(list) => {
		if (list.length) openPanels.value = [list[0].id];
	},
	{ once: true }
);

// the sanitizing happens in RenderHTML
const renderMarkdown = (markdown: string) => marked.parse(markdown, { async: false });
</script>

<style scoped>
.release-body :deep(img) {
	max-width: 100%;
	height: auto;
}
</style>

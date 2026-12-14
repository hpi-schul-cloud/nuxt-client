<template>
	<DefaultWireframe max-width="full" :breadcrumbs="breadcrumbs">
		<template #header>
			<h1 class="d-sr-only">{{ t("pages.help.title") }}</h1>
		</template>

		<HelpSearch class="mb-4" />

		<p class="d-md-none">
			{{ t("pages.help.article.cantRead") }}
			<a :href="articleUrl" target="_blank" rel="noopener" data-testid="help-article-open-link-mobile">
				{{ t("pages.help.article.openInConfluence") }}
				<VIcon :icon="mdiOpenInNew" size="small" />
			</a>
		</p>

		<iframe
			:src="`${articleUrl}&frameable=true`"
			:title="t('pages.help.title')"
			class="help-article-frame"
			data-testid="help-article-frame"
		/>

		<div class="d-flex justify-end">
			<a :href="articleUrl" target="_blank" rel="noopener" data-testid="help-article-open-link">
				{{ t("pages.help.article.openArticleInConfluence") }}
				<VIcon :icon="mdiOpenInNew" size="small" />
			</a>
		</div>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import HelpSearch from "./HelpSearch.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { CONFLUENCE_BASE_URL } from "@data-help";
import { mdiOpenInNew } from "@icons/material";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ articleId: string }>();

const { t } = useI18n();

useTitle(buildPageTitle(t("pages.help.title")));

const articleUrl = computed(() => `${CONFLUENCE_BASE_URL}/pages/viewpage.action?pageId=${props.articleId}`);

const breadcrumbs = computed<Breadcrumb[]>(() => [{ title: t("pages.help.title"), to: "/help/articles" }]);
</script>

<style scoped>
.help-article-frame {
	width: 100%;
	height: 75vh;
	border: none;
}
</style>

<template>
	<DefaultWireframe max-width="full" main-with-bottom-padding>
		<template #header>
			<h1 data-testid="help-article-title">{{ article?.title ?? "Hilfebereich" }}</h1>
		</template>

		<div class="help-article-page">
			<nav aria-label="Brotkrumennavigation" class="help-breadcrumbs">
				<a href="/help">Hilfebereich</a>
				<template v-for="ancestor in ancestors" :key="ancestor.id">
					<span aria-hidden="true"> / </span>
					<a :href="articlePath(ancestor.id)">{{ ancestor.title }}</a>
				</template>
			</nav>

			<p v-if="loading" role="status">Hilfeseite wird geladen …</p>
			<div v-else-if="loadError" role="alert">
				<p>Die Hilfeseiten konnten nicht geladen werden. Bitte versuchen Sie es später erneut.</p>
				<a href="/help">Zur Übersicht der Hilfeartikel</a>
			</div>
			<div v-else-if="!article" role="alert">
				<p>Dieser Hilfeartikel wurde nicht gefunden.</p>
				<a href="/help">Zur Übersicht der Hilfeartikel</a>
			</div>
			<template v-else>
				<RenderHTML class="help-article-content" :html="article.content" config="helpArticle" />
				<section v-if="children.length" class="help-article-children" aria-labelledby="help-article-children-title">
					<h2 id="help-article-children-title">Weitere Artikel</h2>
					<ul>
						<li v-for="child in children" :key="child.id">
							<a :href="articlePath(child.id)">{{ child.title }}</a>
						</li>
					</ul>
				</section>
				<a class="help-back-link" href="/help">Zurück zum Hilfebereich</a>
			</template>
		</div>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { articlePath, loadHelpContent, type HelpArticle } from "./help.data";
import { buildPageTitle } from "@/utils/pageTitle";
import { RenderHTML } from "@feature-render-html";
import { DefaultWireframe } from "@ui-layout";
import { computed, onMounted, ref } from "vue";
import { useTitle } from "@vueuse/core";

const props = defineProps<{ articleId: string }>();
const content = ref<HelpArticle[]>([]);
const rootId = ref("");
const loading = ref(true);
const loadError = ref(false);

const article = computed(() => content.value.find((entry) => entry.id === props.articleId));
const children = computed(() => content.value.filter((entry) => entry.parentId === props.articleId));
const ancestors = computed(() => {
	const result: HelpArticle[] = [];
	let parentId = article.value?.parentId;
	while (parentId) {
		const parent = content.value.find((entry) => entry.id === parentId);
		if (!parent || parent.id === rootId.value) break;
		result.unshift(parent);
		parentId = parent.parentId;
	}
	return result;
});

useTitle(computed(() => buildPageTitle(article.value?.title ?? "Hilfebereich")));

onMounted(async () => {
	try {
		const helpContent = await loadHelpContent();
		content.value = helpContent.articles;
		rootId.value = helpContent.rootId;
	} catch {
		loadError.value = true;
	} finally {
		loading.value = false;
	}
});
</script>

<style lang="scss">
.help-article-page {
	max-width: 1000px;
	margin: 0 auto;
}

.help-breadcrumbs {
	margin-bottom: 1.5rem;
}

.help-article-content {
	line-height: 1.65;
	word-break: break-word;
}

.help-article-content img {
	max-width: 100%;
	height: auto;
}

.help-article-content table {
	width: 100%;
	border-collapse: collapse;
}

.help-article-content th,
.help-article-content td {
	border: 1px solid #d6d9dc;
	padding: 0.5rem;
	vertical-align: top;
}

.help-article-content .help-callout {
	margin: 1rem 0;
	padding: 0.8rem 1rem;
	border-left: 4px solid #6b7280;
	background: #f5f7f9;
}

.help-article-content .help-callout--warning {
	border-left-color: #b54708;
}

.help-article-content .help-callout--tip,
.help-article-content .help-callout--info {
	border-left-color: #1570ef;
}

.help-article-content details {
	margin: 1rem 0;
}

.help-article-children {
	margin-top: 2rem;
}

.help-back-link {
	display: inline-block;
	margin-top: 2rem;
}
</style>

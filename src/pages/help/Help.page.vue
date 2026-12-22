<template>
	<DefaultWireframe max-width="full" main-with-bottom-padding>
		<template #header>
			<h1 id="help-title" data-testid="help-title">{{ t("global.sidebar.item.helpArea") }}</h1>
		</template>

		<section class="help-page" aria-labelledby="help-title">
			<label class="help-search-label" for="help-search">{{ t("global.label.search") }}</label>
			<input
				id="help-search"
				v-model.trim="searchTerm"
				class="help-search"
				type="search"
				:placeholder="t('global.label.search')"
				:aria-label="t('global.label.search')"
				data-testid="help-search"
			/>

			<p v-if="loading" role="status">Hilfeseiten werden geladen …</p>
			<p v-else-if="loadError" role="alert">Die Hilfeseiten konnten nicht geladen werden. Bitte versuchen Sie es später erneut.</p>

			<div v-else-if="searchTerm" class="help-results" aria-live="polite">
				<h2>Suchergebnisse ({{ searchResults.length }})</h2>
				<p v-if="searchResults.length === 0">Keine passenden Artikel gefunden.</p>
				<ul v-else>
					<li v-for="article in searchResults.slice(0, 30)" :key="article.id">
						<a :href="articlePath(article.id)">{{ article.title }}</a>
						<p>{{ excerpt(article.text) }}</p>
					</li>
				</ul>
				<p v-if="searchResults.length > 30">Bitte präzisieren Sie die Suche, um weitere Treffer zu finden.</p>
			</div>

			<div v-else class="help-topics">
				<p class="help-intro">Auf diesen Seiten finden Sie Anleitungen zu den wichtigsten Funktionen und Arbeitsschritten in der Cloud.</p>
				<section v-if="featuredArticles.length" class="help-first-steps" aria-labelledby="help-first-steps-title">
					<h2 id="help-first-steps-title">Erste Schritte</h2>
					<ul>
						<li v-for="article in featuredArticles" :key="article.id">
							<a :href="articlePath(article.id)">{{ article.title }}</a>
						</li>
					</ul>
				</section>
				<section v-for="topic in topics" :key="topic.id" class="help-topic">
					<h2><a :href="articlePath(topic.id)">{{ topic.title }}</a></h2>
					<p>{{ excerpt(topic.text) }}</p>
					<ul>
						<li v-for="category in childrenOf(articles, topic.id)" :key="category.id">
							<a :href="articlePath(category.id)">{{ category.title }}</a>
						</li>
					</ul>
				</section>
			</div>
		</section>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { articlePath, childrenOf, loadHelpContent, type HelpArticle } from "./help.data";
import { buildPageTitle } from "@/utils/pageTitle";
import { DefaultWireframe } from "@ui-layout";
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useTitle } from "@vueuse/core";

const { t } = useI18n();
const content = ref<HelpArticle[]>([]);
const rootId = ref("");
const featuredIds = ref<string[]>([]);
const searchTerm = ref("");
const loading = ref(true);
const loadError = ref(false);

const articles = computed(() => content.value.filter((article) => article.id !== rootId.value));
const topics = computed(() => childrenOf(content.value, rootId.value));
const featuredArticles = computed(() =>
	featuredIds.value.map((id) => content.value.find((article) => article.id === id)).filter(Boolean) as HelpArticle[]
);
const searchResults = computed(() => {
	const term = searchTerm.value.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
	if (!term) return [];
	return articles.value.filter((article) => {
		const searchableText = `${article.title} ${article.text}`
			.toLocaleLowerCase()
			.normalize("NFD")
			.replace(/[\u0300-\u036f]/g, "");
		return searchableText.includes(term);
	});
});

const excerpt = (text: string) => (text.length > 180 ? `${text.slice(0, 177).trimEnd()}…` : text);

useTitle(buildPageTitle(t("global.sidebar.item.helpArea")));

onMounted(async () => {
	try {
		const helpContent = await loadHelpContent();
		content.value = helpContent.articles;
		rootId.value = helpContent.rootId;
		featuredIds.value = helpContent.featuredIds;
	} catch {
		loadError.value = true;
	} finally {
		loading.value = false;
	}
});
</script>

<style lang="scss" scoped>
.help-page {
	max-width: 1000px;
	margin: 0 auto;
}

.help-search-label {
	display: block;
	font-weight: 600;
	margin-bottom: 0.4rem;
}

.help-search {
	width: 100%;
	min-height: 48px;
	padding: 0.6rem 0.8rem;
	border: 1px solid #6b7280;
	border-radius: 4px;
	font: inherit;
}

.help-intro {
	margin: 1.5rem 0;
}

.help-topics {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
	gap: 1.25rem;
}

.help-topic,
.help-results {
	padding: 1.25rem;
	border: 1px solid #d6d9dc;
	border-radius: 6px;
}

.help-topic h2,
.help-results h2 {
	font-size: 1.25rem;
}

.help-topic ul,
.help-results ul {
	padding-left: 1.25rem;
}

.help-results li + li {
	margin-top: 1rem;
}
</style>

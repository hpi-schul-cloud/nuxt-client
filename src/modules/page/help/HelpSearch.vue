<template>
	<div class="help-search">
		<VTextField
			v-model="query"
			v-input-attrs="{ 'data-testid': 'help_search_bar' }"
			:label="t('pages.help.search.label')"
			:aria-label="t('pages.help.search.ariaLabel')"
			:prepend-inner-icon="mdiMagnify"
			:loading="isSearching"
			autocomplete="off"
			clearable
			hide-details
		/>
		<VList v-if="query" class="help-search-results" data-testid="help_search_results" lines="two">
			<template v-if="results.length">
				<VListItem
					v-for="result in results"
					:key="result.id"
					:to="`/help/confluence/${result.id}`"
					:title="result.title"
					:subtitle="result.shortDescription"
				/>
			</template>
			<VListItem
				v-else-if="hasSearched && !isSearching"
				:title="t('pages.help.search.noResults.title')"
				:subtitle="t('pages.help.search.noResults.text')"
				disabled
			/>
		</VList>
	</div>
</template>

<script setup lang="ts">
import { vInputAttrs } from "@/directives/inputAttrs.directive";
import { useConfluenceSearch } from "@data-help";
import { mdiMagnify } from "@icons/material";
import { watchDebounced } from "@vueuse/core";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { results, isSearching, hasSearched, search } = useConfluenceSearch();

const query = ref<string | null>("");

watchDebounced(query, (value) => search(value ?? ""), { debounce: 300 });
</script>

<style scoped>
.help-search {
	position: relative;
}

.help-search-results {
	position: absolute;
	z-index: 10;
	width: 100%;
	max-height: 400px;
	overflow-y: auto;
}
</style>

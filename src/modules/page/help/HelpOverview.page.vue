<template>
	<DefaultWireframe max-width="full">
		<template #header>
			<h1 id="page-title">{{ t("pages.help.title") }}</h1>
		</template>

		<HelpSearch class="mb-6" />

		<VRow>
			<VCol id="erste_schritte" cols="12">
				<VCard>
					<VCardTitle class="text-h4">{{ t("pages.help.firstSteps.title") }}</VCardTitle>
					<VCardText>
						<HelpLinkGroup :links="firstStepsLinks" />
					</VCardText>
				</VCard>
			</VCol>

			<VCol v-for="topic in helpTopics" :id="topic.title" :key="topic.id" cols="12" md="6">
				<VCard class="h-100">
					<VCardTitle class="text-h4">
						<VIcon v-if="getTopicIcon(topic.icon)" :icon="getTopicIcon(topic.icon)" class="mr-2" />
						{{ topic.title }}
					</VCardTitle>
					<VCardText>
						<VExpansionPanels variant="accordion" multiple>
							<template v-for="category in topic.categories" :key="category.id">
								<VExpansionPanel v-if="category.articles?.length" :data-testid="`help-category-${category.id}`">
									<VExpansionPanelTitle>
										<h3 class="text-h5">{{ category.title }}</h3>
									</VExpansionPanelTitle>
									<VExpansionPanelText>
										<ul>
											<li v-for="article in category.articles" :key="article.id">
												<RouterLink :to="`/help/confluence/${article.id}`">{{ article.title }}</RouterLink>
											</li>
										</ul>
									</VExpansionPanelText>
								</VExpansionPanel>
								<VListItem
									v-else
									:to="`/help/confluence/${category.id}`"
									class="help-category-link"
									:data-testid="`help-category-${category.id}`"
								>
									<h3 class="text-h5">{{ category.title }}</h3>
								</VListItem>
							</template>
						</VExpansionPanels>
					</VCardText>
				</VCard>
			</VCol>

			<VCol id="nutzungshilfen" cols="12">
				<VCard>
					<VCardTitle class="text-h4">{{ t("pages.help.usageHelp.title") }}</VCardTitle>
					<VCardText>
						<HelpLinkGroup :links="usageHelpLinks" />
					</VCardText>
				</VCard>
			</VCol>
		</VRow>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { firstStepsLinks, getTopicIcon, getUsageHelpLinks } from "./help-content";
import { helpTopics } from "./help-topics";
import HelpLinkGroup from "./HelpLinkGroup.vue";
import HelpSearch from "./HelpSearch.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { useAppStoreRefs } from "@data-app";
import { useEnvConfig } from "@data-env";
import { DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { isStudent } = useAppStoreRefs();

useTitle(buildPageTitle(t("pages.help.title")));

const usageHelpLinks = computed(() => getUsageHelpLinks(useEnvConfig().value.TRAINING_URL, isStudent.value));
</script>

<style scoped>
.help-category-link {
	border-bottom: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>

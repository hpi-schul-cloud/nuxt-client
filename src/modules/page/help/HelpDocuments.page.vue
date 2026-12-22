<template>
	<DefaultWireframe max-width="short" :breadcrumbs="breadcrumbs">
		<template #header>
			<h1 id="page-title">{{ t("pages.help.documents.title") }}</h1>
		</template>

		<SvsLoading :loading-state="loadingState">
			<InfoAlert v-if="sections.length === 0" data-testid="help-documents-empty">
				{{ t("pages.help.documents.empty") }}
			</InfoAlert>
			<VExpansionPanels v-else :model-value="[0]" multiple data-testid="help-documents">
				<VExpansionPanel
					v-for="(section, index) in sections"
					:key="section.title"
					:value="index"
					:data-testid="`help-documents-section-${index}`"
				>
					<VExpansionPanelTitle>
						<h2 class="text-h5 mb-0">{{ section.title }}</h2>
					</VExpansionPanelTitle>
					<VExpansionPanelText>
						<RenderHTML :html="section.content" />
					</VExpansionPanelText>
				</VExpansionPanel>
			</VExpansionPanels>
		</SvsLoading>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { buildPageTitle } from "@/utils/pageTitle";
import { useHelpDocuments } from "@data-help";
import { RenderHTML } from "@feature-render-html";
import { InfoAlert } from "@ui-alert";
import { SvsLoading } from "@ui-containers";
import { Breadcrumb, DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed, onMounted } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { sections, loadingState, fetchHelpDocuments } = useHelpDocuments();

useTitle(buildPageTitle(t("pages.help.documents.title")));

const breadcrumbs = computed<Breadcrumb[]>(() => [{ title: t("pages.help.title"), to: "/help/articles" }]);

onMounted(fetchHelpDocuments);
</script>

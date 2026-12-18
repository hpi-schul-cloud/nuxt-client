<template>
	<div class="py-6" data-testid="help-not-found">
		<h1 class="text-h4 mb-2">{{ t("pages.help.notFound.title") }}</h1>
		<p class="text-medium-emphasis">{{ t("pages.help.notFound.text") }}</p>
		<VBtn color="primary" variant="flat" :to="HELP_ROUTE">{{ t("pages.help.notFound.home") }}</VBtn>
	</div>
</template>

<script setup lang="ts">
import { HELP_ROUTE } from "@feature-help";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
</script>

<template>
	<VBtn
		v-if="isVisible"
		:icon="mdiHelpCircleOutline"
		variant="text"
		:aria-label="t('feature.help.page.button')"
		:title="t('feature.help.page.button')"
		data-testid="help-page-button"
		@click="open"
	/>
</template>

<script setup lang="ts">
import { useHelpCenterStore, useHelpFlags } from "@data-help";
import { mdiHelpCircleOutline } from "@icons/material";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";

/**
 * „Hilfe zu dieser Seite“ in der Kopfzeile: öffnet die Seitenleiste mit allen Hilfen, deren ui_contexts den
 * Routennamen der aktuellen Seite enthalten. Nur mit eingeschalteter Kontexthilfe und nur, wenn es solche Hilfen gibt.
 */
const { t } = useI18n();
const store = useHelpCenterStore();
const route = useRoute();
const { isContextHelpEnabled } = useHelpFlags();

const routeName = computed(() => String(route.name ?? ""));
const isVisible = computed(
	() => isContextHelpEnabled.value && !!routeName.value && (store.repo?.forPage(routeName.value).length ?? 0) > 0
);

const open = () => {
	store.openPanel({ routeName: routeName.value });
	store.track({ name: "help_context_open", context: `page:${routeName.value}`, form: "seitenleiste" });
};

watch(
	isContextHelpEnabled,
	(enabled) => {
		if (enabled) void store.ensureLoaded();
	},
	{ immediate: true }
);
</script>

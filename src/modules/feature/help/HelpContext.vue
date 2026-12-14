<template>
	<span v-if="target" class="help-context" data-testid="help-context">
		<VBtn
			v-if="variant === 'icon'"
			:icon="mdiHelpCircleOutline"
			variant="text"
			size="small"
			density="comfortable"
			:aria-label="ariaLabel"
			:title="ariaLabel"
			:loading="isOpening"
			:data-testid="`help-context-${id}`"
			@click="open"
		/>
		<VBtn
			v-else
			variant="text"
			size="small"
			color="primary"
			:prepend-icon="mdiHelpCircleOutline"
			:loading="isOpening"
			:data-testid="`help-context-${id}`"
			@click="open"
		>
			{{ text ?? t("feature.help.context.more") }}
		</VBtn>

		<!-- kleines Fenster: ein, zwei Sätze direkt an der Stelle, ohne die Seite zu verlassen -->
		<VDialog v-model="isDialogOpen" max-width="440" data-testid="help-context-dialog">
			<VCard>
				<VCardTitle class="d-flex align-center ga-2 text-wrap">
					<VIcon :icon="mdiHelpCircleOutline" color="primary" size="22" />
					<span :lang="target.unit.lang">{{ title }}</span>
				</VCardTitle>
				<VCardText class="pb-2">
					<div
						v-dompurify-html:helpContent="dialogHtml"
						class="help-prose help-prose--compact"
						:lang="target.unit.lang"
						data-testid="help-context-dialog-text"
					/>
					<p v-if="target.unit.lang !== store.locale" class="text-caption text-medium-emphasis mt-2 mb-0">
						{{ t("feature.help.context.fallback") }}
					</p>
				</VCardText>
				<VCardActions>
					<VBtn variant="text" color="primary" data-testid="help-context-more" @click="openMore">
						{{ t("feature.help.context.more") }}
					</VBtn>
					<VSpacer />
					<VBtn variant="text" @click="isDialogOpen = false">{{ t("feature.help.context.close") }}</VBtn>
				</VCardActions>
			</VCard>
		</VDialog>
	</span>
</template>

<script setup lang="ts">
import "./help-content.scss";
import { useHelpCenterStore, useHelpFlags } from "@data-help";
import { mdiHelpCircleOutline } from "@icons/material";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

/**
 * Hilfepunkt an einer beliebigen Stelle der Oberfläche: <HelpContext id="rooms.was-ist" label="Räume" />.
 *
 * Was erscheint, steht in content/help/kontexte.yml (Redaktion/PO ändern es ohne Code). Kurze Texte öffnen ein kleines
 * Fenster, Inhalte mit Schritten, Listen oder Bildern die Seitenleiste. Ohne eingeschaltete Kontexthilfe
 * (FEATURE_HELP_CONTEXT_ENABLED) oder wenn das Ziel hier nicht gilt, wird nichts angezeigt.
 */
const props = withDefaults(
	defineProps<{
		/** Schlüssel aus kontexte.yml */
		id: string;
		/** wozu die Hilfe gehört (für Screenreader: „Hilfe: Räume“) */
		label?: string;
		variant?: "icon" | "text";
		/** Text der Schaltfläche bei variant="text" */
		text?: string;
	}>(),
	{ variant: "icon", label: undefined, text: undefined }
);

const { t } = useI18n();
const store = useHelpCenterStore();
const { isContextHelpEnabled } = useHelpFlags();

const target = computed(() => (isContextHelpEnabled.value ? store.resolveContext(props.id) : undefined));
const ariaLabel = computed(() =>
	t("feature.help.context.aria", { title: props.label ?? target.value?.unit.title ?? t("pages.help.title") })
);
const title = computed(() => {
	const tg = target.value;
	if (!tg) return "";
	const heading = tg.kind === "section" ? tg.unit.headings.find((h) => h.id === tg.anchor) : undefined;
	return heading?.text ?? tg.unit.title;
});

const isDialogOpen = ref(false);
const dialogHtml = ref("");
const isOpening = ref(false);

const open = async () => {
	const tg = target.value;
	if (!tg) return;
	isOpening.value = true;
	try {
		const { html, form } = await store.contextContent(tg);
		store.track({ name: "help_context_open", context: props.id, form });
		if (form === "fenster") {
			dialogHtml.value = html;
			isDialogOpen.value = true;
		} else {
			store.openPanel({
				unitId: tg.unit.id,
				anchor: tg.kind === "section" ? tg.anchor : undefined,
				pageLabel: props.label,
			});
		}
	} finally {
		isOpening.value = false;
	}
};

const openMore = () => {
	isDialogOpen.value = false;
	if (target.value) store.openPanel({ unitId: target.value.unit.id, pageLabel: props.label });
};

const load = () => {
	if (isContextHelpEnabled.value) void store.ensureLoaded();
};
onMounted(load);
watch(isContextHelpEnabled, load);
</script>

<style scoped>
.help-context {
	display: inline-flex;
	vertical-align: middle;
}
</style>

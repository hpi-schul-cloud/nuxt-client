<template>
	<div>
		<VSkeletonLoader
			v-if="!html && !hasError"
			type="paragraph, image, paragraph"
			class="bg-transparent"
			data-testid="help-unit-loading"
		/>
		<VAlert v-else-if="hasError" type="error" variant="tonal" data-testid="help-unit-error">
			{{ t("pages.help.loadError") }}
			<template #append>
				<VBtn variant="text" @click="store.loadUnit(unitId)">{{ t("pages.help.retry") }}</VBtn>
			</template>
		</VAlert>
		<!-- HTML: zur Build-Zeit aus Markdown erzeugt (markdown-it, ohne Roh-HTML) und hier zusätzlich mit DOMPurify bereinigt -->
		<div
			v-else
			ref="root"
			v-dompurify-html:helpContent="html"
			class="help-prose"
			:class="{ 'help-prose--compact': compact }"
			:lang="lang"
			data-testid="help-unit-content"
			@click="onClick"
		/>
		<HelpImageLightbox v-model="lightboxIndex" :images="images" />
	</div>
</template>

<script setup lang="ts">
import "./help-content.scss";
import { UNIT_ROUTE_PREFIX } from "./help-links";
import HelpImageLightbox from "./HelpImageLightbox.vue";
import { useHelpCenterStore } from "@data-help";
import { computed, nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

/**
 * Inhalt einer Einheit. Ergänzt Vergrößerung der Screenshots, die Kennzeichnung von Instanzblöcken und fängt
 * Links auf andere Einheiten ab: Eingebettet (`embedded`, Seitenleiste) meldet sie `navigate`, sonst navigiert
 * der Router.
 */
const props = defineProps<{ unitId: string; compact?: boolean; lang?: string; embedded?: boolean }>();
const emit = defineEmits<{ navigate: [id: string, anchor: string | undefined]; rendered: [] }>();

const { t } = useI18n();
const store = useHelpCenterStore();
const router = useRouter();

const root = ref<HTMLElement>();
const images = ref<{ src: string; alt: string }[]>([]);
const lightboxIndex = ref<number | null>(null);

const html = computed(() => store.unitHtml[props.unitId]);
const hasError = computed(() => store.unitErrors.has(props.unitId));

const enhance = () => {
	const el = root.value;
	if (!el) return;
	el.querySelectorAll<HTMLElement>(".help-tenant").forEach((block) => {
		const tenants = (block.dataset.tenants ?? "").split(/\s+/).filter(Boolean);
		block.dataset.label = t("pages.help.content.only", {
			list: tenants.map((x) => t(`pages.help.tenant.${x}`)).join(", "),
		});
	});
	const imgs = [...el.querySelectorAll<HTMLImageElement>("img[data-zoomable]")];
	images.value = imgs.map((img) => ({ src: img.getAttribute("src") ?? "", alt: img.alt }));
	imgs.forEach((img, i) => {
		img.tabIndex = 0;
		img.setAttribute("role", "button");
		img.setAttribute("aria-label", t("pages.help.content.zoom", { alt: img.alt }));
		img.onclick = () => (lightboxIndex.value = i);
		img.onkeydown = (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				lightboxIndex.value = i;
			}
		};
	});
};

const onClick = (e: MouseEvent) => {
	const a = (e.target as HTMLElement).closest("a");
	const href = a?.getAttribute("href") ?? "";
	if (!a || !href.startsWith(UNIT_ROUTE_PREFIX) || e.ctrlKey || e.metaKey) return;
	e.preventDefault();
	const [id, anchor] = href.slice(UNIT_ROUTE_PREFIX.length).split("#");
	if (props.embedded) emit("navigate", id, anchor);
	else void router.push(href);
};

watch(
	() => props.unitId,
	(id) => void store.loadUnit(id),
	{ immediate: true }
);
watch(
	html,
	async (value) => {
		if (!value) return;
		await nextTick();
		enhance();
		emit("rendered");
	},
	{ immediate: true }
);
</script>

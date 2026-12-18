<template>
	<VDialog v-model="isOpen" max-width="1200" data-testid="help-lightbox" @keydown="onKey">
		<VCard v-if="current" class="pa-2">
			<div class="d-flex align-center px-2 pt-1">
				<span class="text-body-2 text-medium-emphasis">
					{{ t("pages.help.lightbox.count", { index: (index ?? 0) + 1, total: images.length }) }}
				</span>
				<VSpacer />
				<VBtn :icon="mdiClose" variant="text" :aria-label="t('pages.help.lightbox.close')" @click="isOpen = false" />
			</div>
			<div class="d-flex align-center ga-2">
				<VBtn
					v-if="images.length > 1"
					:icon="mdiChevronLeft"
					variant="tonal"
					:aria-label="t('pages.help.lightbox.prev')"
					@click="step(-1)"
				/>
				<img :src="current.src" :alt="current.alt" class="help-lightbox__img" />
				<VBtn
					v-if="images.length > 1"
					:icon="mdiChevronRight"
					variant="tonal"
					:aria-label="t('pages.help.lightbox.next')"
					@click="step(1)"
				/>
			</div>
			<p class="text-body-2 text-center pa-3 mb-0">{{ current.alt }}</p>
		</VCard>
	</VDialog>
</template>

<script setup lang="ts">
import { mdiChevronLeft, mdiChevronRight, mdiClose } from "@icons/material";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ images: { src: string; alt: string }[] }>();
const index = defineModel<number | null>({ required: true });
const { t } = useI18n();

const isOpen = computed({
	get: () => index.value !== null,
	set: (v) => {
		if (!v) index.value = null;
	},
});
const current = computed(() => (index.value !== null ? props.images[index.value] : null));
const step = (d: number) => {
	if (index.value === null) return;
	index.value = (index.value + d + props.images.length) % props.images.length;
};
const onKey = (e: KeyboardEvent) => {
	if (e.key === "ArrowRight") step(1);
	if (e.key === "ArrowLeft") step(-1);
};
</script>

<style scoped>
.help-lightbox__img {
	flex: 1;
	min-width: 0;
	max-height: 78vh;
	object-fit: contain;
	border-radius: 8px;
}
</style>

<template>
	<VRow>
		<VCol v-for="link in links" :key="link.href" cols="6" :sm="12 / Math.min(links.length, 4)">
			<VCard
				class="help-link h-100 d-flex flex-column align-center justify-center pa-4 text-center"
				variant="flat"
				:href="link.href"
				:target="isExternalLink(link.href) ? '_blank' : undefined"
				:rel="isExternalLink(link.href) ? 'noopener' : undefined"
				:aria-label="isExternalLink(link.href) ? `${t(link.titleKey)} ${t('pages.help.openInNewTab')}` : undefined"
			>
				<img v-if="link.imgSrc" :src="link.imgSrc" alt="" class="help-link-image mb-2" />
				<VIcon v-if="link.icon" :icon="link.icon" size="40" class="mb-2" />
				<span>{{ t(link.titleKey) }}</span>
			</VCard>
		</VCol>
	</VRow>
</template>

<script setup lang="ts">
import { HelpLink, isExternalLink } from "./help-content";
import { useI18n } from "vue-i18n";

defineProps<{ links: HelpLink[] }>();

const { t } = useI18n();
</script>

<style scoped>
.help-link-image {
	max-width: 80px;
	max-height: 80px;
}
</style>

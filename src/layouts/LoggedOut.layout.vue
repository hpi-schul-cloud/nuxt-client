<template>
	<div class="page">
		<div class="topbar" data-testid="logged-out-top-bar">
			<NavigationBar :img="logo" />
		</div>
		<div :class="[isMobile ? 'small-wrapper' : 'wrapper', { 'wrapper--full-width': fullWidth }]">
			<slot />
		</div>
		<TheFooter />
	</div>
</template>

<script setup lang="ts">
import NavigationBar from "@/components/legacy/NavigationBar.vue";
import TheFooter from "@/components/legacy/TheFooter.vue";
import { imgLogoMonoAssets } from "@/utils/image.utils";
import { useAppStoreRefs } from "@data-app";
import { useEnvConfig } from "@data-env";
import { computed, watch } from "vue";
import { useRouter } from "vue-router";
import { useDisplay } from "vuetify";

const { xs } = useDisplay();
const { applicationError } = useAppStoreRefs();
const router = useRouter();
// pages built on DefaultWireframe (e.g. the help center) use the container of logo and footer
const fullWidth = computed(() => router.currentRoute.value.meta.fullWidth === true);

const logo = computed(() => imgLogoMonoAssets[useEnvConfig().value.SC_THEME]?.logo);

const isMobile = computed(() => xs.value);

watch(
	() => applicationError.value?.status,
	(to) => {
		if (to !== undefined) {
			// prevent NavigationDuplicated error: "navigationduplicated avoided redundant navigation to current location"
			if (router.currentRoute.value.path !== "/error") {
				router.replace("/error");
			}
		}
	},
	{ immediate: true }
);
</script>

<style lang="scss" scoped>
.page {
	display: grid;
	grid-template-areas:
		"side top"
		"side content"
		"side footer";
	grid-template-rows: auto 1fr auto;
	// minmax: wide content (tables, long words) must not widen the whole page
	grid-template-columns: 0 minmax(0, 1fr);
	max-width: 100%;
	min-height: 100vh;
}

.topbar {
	grid-area: top;
	// stays on top like the logged-in top bar; DefaultWireframe pins its divider right below it
	position: sticky;
	top: 0;
	z-index: var(--z-floating);
	background-color: rgb(var(--v-theme-surface));
}

.footer {
	grid-area: footer;
}

.small-wrapper {
	grid-area: content;
	min-height: 100vh;
	padding: 16px;
}

.wrapper {
	grid-area: content;
	padding-right: 15px;
	padding-left: 15px;
	margin: 24px auto;
}

// Pages built on DefaultWireframe (24px padding) in the same centered container as the logo and
// footer: NavigationBar uses 960px / 1140px containers with 5px padding, so 24 - 5 = 19px extra per side
// lets the text start exactly below the logo. Below 992px the logo is centered and the page uses the width.
.wrapper--full-width {
	box-sizing: border-box;
	width: 100%;
	margin: 24px 0 0;
	padding: 0 16px;

	@media (min-width: 992px) {
		max-width: calc(960px + 38px);
		margin: 24px auto 0;
		padding: 0;
	}

	@media (min-width: 1200px) {
		max-width: calc(1140px + 38px);
	}
}

.small-wrapper.wrapper--full-width {
	padding: 0;
}
</style>

<template>
	<SvsDialog
		:model-value="hasNewReleaseNotes"
		title="pages.dashboard.new.features.available"
		@cancel="setReleasePreferences"
	>
		<template #content>
			<div class="text-md">
				{{ t("pages.dashboard.new.features", { instanceTitle: envConfig.SC_TITLE }) }}
				{{ t("pages.dashboard.new.features.forward") }}
			</div>
			<VImg class="w-75 d-block mx-auto" src="@/assets/img/surprise.svg" alt="" role="presentation" max-width="360" />
		</template>
		<template #actions>
			<VBtn class="w-100" color="primary" variant="flat" :text="t('common.labels.moreInfo')" @click="toReleasesRoute" />
		</template>
	</SvsDialog>
</template>

<script lang="ts" setup>
import { useSafeAxiosRunner } from "@/composables/async-tasks.composable";
import { $axios } from "@/utils/api";
import { ReleaseApiFactory } from "@api-server";
import { useAppStore, useAppStoreRefs } from "@data-app";
import { useEnvConfig } from "@data-env";
import { SvsDialog } from "@ui-dialog";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const envConfig = useEnvConfig();
const router = useRouter();
const { updateUserPreferences } = useAppStore();
const { userPreferences } = useAppStoreRefs();
const { t } = useI18n();

const releasesApi = ReleaseApiFactory(undefined, "/v3", $axios);

const { data: releasesResponse } = useSafeAxiosRunner(() => releasesApi.releasesControllerGetReleases(0, 1));
const latestRelease = computed(() => releasesResponse.value?.data.data?.[0]);

// New users should not see release notes on first login. Thus it is not shown when no preference is set.
const hasNewReleaseNotes = computed(() => {
	const publishedAt = latestRelease.value?.publishedAt;
	const lastSeenDate = userPreferences.value?.releaseDate;

	if (!publishedAt || !lastSeenDate) return false;

	return new Date(lastSeenDate) < new Date(publishedAt);
});

const setReleasePreferences = async () => {
	if (!latestRelease.value) return;

	await updateUserPreferences({ releaseDate: latestRelease.value!.publishedAt });
};

const toReleasesRoute = async () => {
	await setReleasePreferences();
	await router.push("/system/releases");
};

watch(
	latestRelease,
	(release) => {
		if (release && !userPreferences.value?.releaseDate) {
			setReleasePreferences();
		}
	},
	{ once: true }
);
</script>

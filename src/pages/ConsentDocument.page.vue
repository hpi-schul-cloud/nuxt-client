<template>
	<DefaultWireframe max-width="short" :headline="title">
		<div v-if="hasError">
			<ErrorAlert data-testid="consent-document-error">{{ t("pages.consentDocument.loadError") }}</ErrorAlert>
			<VBtn color="primary" variant="flat" data-testid="consent-document-retry" @click="loadDocument">
				{{ t("pages.consentDocument.retry") }}
			</VBtn>
		</div>
		<VProgressCircular
			v-else-if="!schoolDocument"
			indeterminate
			color="primary"
			data-testid="consent-document-loading"
		/>
		<div v-else>
			<p data-testid="consent-document-downloaded">
				{{ t("pages.consentDocument.schoolDocumentDownloaded") }}
			</p>
			<VBtn color="primary" variant="flat" data-testid="consent-document-download" @click="downloadSchoolDocument">
				{{ t("common.actions.download") }}
			</VBtn>
		</div>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { downloadFile } from "@/utils/fileHelper";
import { buildPageTitle } from "@/utils/pageTitle";
import { ConsentType, SchulcloudTheme } from "@api-server";
import { useAppStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { useFilePaths } from "@data-file";
import { useConsentDocument } from "@data-school";
import { ErrorAlert } from "@ui-alert";
import { DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

type Props = {
	consentType: ConsentType;
};

const props = defineProps<Props>();

const { t } = useI18n();
const appStore = useAppStore();
const { specificFiles } = useFilePaths();
const { fetchLatestDocument } = useConsentDocument();
const envConfig = useEnvConfig();

const isThr = computed(() => envConfig.value.SC_THEME === SchulcloudTheme.THR);

const title = computed(() => {
	if (props.consentType === ConsentType.TERMS_OF_USE) return t("common.words.termsOfUse");
	return isThr.value ? t("components.legacy.footer.privacy_policy_thr") : t("common.words.privacyPolicy");
});

const fileName = computed(() => {
	if (props.consentType === ConsentType.TERMS_OF_USE) return t("pages.administration.school.index.termsOfUse.fileName");
	return isThr.value
		? t("pages.consentDocument.fileName.privacyThr")
		: t("pages.administration.school.index.schoolPolicy.fileName");
});

useTitle(buildPageTitle(title.value));

const schoolDocument = ref<string>();
const hasError = ref(false);

// a late response must not redirect or download after the user has left the page
let isActive = true;
onBeforeUnmount(() => {
	isActive = false;
});

const downloadSchoolDocument = () => {
	if (schoolDocument.value) {
		// with extension like the legacy download, browsers do not add it reliably for data urls
		downloadFile(schoolDocument.value, `${fileName.value}.pdf`);
	}
};

const openDefaultDocument = () => {
	const defaultUrl =
		props.consentType === ConsentType.TERMS_OF_USE ? specificFiles.value.termsOfUse : specificFiles.value.privacy;
	window.location.replace(defaultUrl);
};

const loadDocument = async () => {
	hasError.value = false;
	const schoolId = appStore.isLoggedIn ? appStore.school?.id : undefined;
	const { success, document: consentDocument } = await fetchLatestDocument(props.consentType, schoolId);

	if (!isActive) return;

	// only fall back to the default document when the lookup worked, otherwise a school could get the wrong document
	if (!success) {
		hasError.value = true;
		return;
	}

	if (!consentDocument) {
		openDefaultDocument();
		return;
	}

	schoolDocument.value = consentDocument.data;
	downloadSchoolDocument();
};

onMounted(loadDocument);
</script>

<template>
	<DefaultWireframe max-width="short" :headline="title">
		<div v-if="hasError">
			<ErrorAlert data-testid="consent-document-error">{{ t("pages.consentDocument.loadError") }}</ErrorAlert>
			<VBtn color="primary" variant="flat" data-testid="consent-document-retry" @click="loadDocument">
				{{ t("pages.consentDocument.retry") }}
			</VBtn>
		</div>
		<VProgressCircular
			v-else
			indeterminate
			color="primary"
			:aria-label="t('common.loading.text')"
			data-testid="consent-document-loading"
		/>
	</DefaultWireframe>
</template>

<script setup lang="ts">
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
const { fetchLatestDocument, getDocumentFileUrl } = useConsentDocument();
const envConfig = useEnvConfig();

// FIXME: the page should not check the theme; the state-specific texts belong in configuration (SVSDEV-747)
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

const hasError = ref(false);

// a late response must not redirect after the user has left the page
let isActive = true;
onBeforeUnmount(() => {
	isActive = false;
});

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

	// like the default document, the pdf replaces this page in the (new) tab; the browser viewer offers the download
	const fileUrl = await getDocumentFileUrl(consentDocument.id, `${fileName.value}.pdf`);
	if (!isActive) return;

	window.location.replace(fileUrl);
};

onMounted(loadDocument);
</script>

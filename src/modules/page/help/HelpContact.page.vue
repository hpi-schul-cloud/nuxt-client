<template>
	<DefaultWireframe max-width="short">
		<template #header>
			<h1 id="page-title">{{ t("pages.help.contact.title") }}</h1>
		</template>

		<fieldset class="help-message-type mb-2">
			<legend class="mb-2">{{ t("pages.help.contact.messageType.legend") }}</legend>
			<VBtnToggle v-model="messageType" mandatory color="primary" variant="outlined" divided>
				<VBtn id="bug" value="problem" data-testid="help-contact-type-problem">
					{{ t("pages.help.contact.messageType.problem") }}
				</VBtn>
				<VBtn id="wish" value="wish" data-testid="help-contact-type-wish">
					{{ t("pages.help.contact.messageType.wish") }}
				</VBtn>
			</VBtnToggle>
		</fieldset>

		<HelpContactForm :key="`${messageType}-${formKey}`" :type="messageType" :loading="isSending" @submit="onSubmit" />

		<p id="feedback_header" class="mt-4">{{ t("pages.help.contact.thankYou", { shortTitle }) }}</p>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import HelpContactForm from "./HelpContactForm.vue";
import { buildPageTitle } from "@/utils/pageTitle";
import { notifyError, notifySuccess } from "@data-app";
import { useEnvConfig } from "@data-env";
import { HelpdeskMessageType, useHelpdesk } from "@data-help";
import { DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();
const { sendMessage, isSending } = useHelpdesk();

useTitle(buildPageTitle(t("pages.help.contact.title")));

const shortTitle = computed(() => useEnvConfig().value.SC_TITLE);

const messageType = ref<HelpdeskMessageType>("problem");
const formKey = ref(0);

const onSubmit = async (formData: FormData) => {
	const success = await sendMessage(messageType.value, formData);

	if (success) {
		notifySuccess(t("pages.help.contact.success"));
		// renders an empty form again, like the page reload in the legacy client
		formKey.value++;
	} else {
		notifyError(t("pages.help.contact.error"));
	}
};
</script>

<style scoped>
.help-message-type {
	border: none;
}
</style>

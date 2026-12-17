<template>
	<DefaultWireframe :headline="t('pages.recovery.title')" max-width="short">
		<VCard class="recovery-card" rounded="lg" variant="outlined">
			<VCardText class="pa-6 pa-sm-8">
				<template v-if="complete">
					<VAlert class="mb-6" role="status" type="success" variant="tonal">
						{{ t("pages.recovery.requestConfirmation") }}
					</VAlert>
					<h2 class="text-h6 mb-3">{{ t("pages.recovery.troubleshootingTitle") }}</h2>
					<ul class="recovery-guidance">
						<li>{{ t("pages.recovery.correctLogin") }}</li>
						<li>{{ t("pages.recovery.completeRegistration") }}</li>
						<li>{{ t("pages.recovery.externalCredentials") }}</li>
						<li>{{ t("pages.recovery.changedEmail") }}</li>
					</ul>
				</template>
				<template v-else-if="token && tokenChecked && tokenCheckFailed">
					<ErrorAlert class="mb-4">{{ t("pages.recovery.genericError") }}</ErrorAlert>
					<VBtn color="primary" variant="flat" to="/password-recovery">
						{{ t("pages.recovery.requestAnother") }}
					</VBtn>
				</template>
				<template v-else-if="token && tokenChecked && !tokenValid">
					<VAlert class="mb-6" type="warning" variant="tonal">
						{{ t("pages.recovery.invalidLink") }}
					</VAlert>
					<VBtn color="primary" variant="flat" to="/password-recovery">
						{{ t("pages.recovery.requestAnother") }}
					</VBtn>
				</template>
				<VForm v-else-if="token && tokenValid" @submit.prevent="resetPassword">
					<VTextField
						v-model="password"
						:label="t('pages.recovery.newCredential')"
						:rules="[validatePassword]"
						variant="outlined"
						type="password"
						autocomplete="new-password"
						aria-describedby="password-instructions"
						required
						data-testid="password"
					/>
					<ul id="password-instructions" class="password-guidance mb-6">
						<li>{{ t("pages.recovery.credentialRequirements") }}</li>
					</ul>
					<VTextField
						v-model="passwordConfirmation"
						:label="t('pages.recovery.confirmCredential')"
						variant="outlined"
						type="password"
						autocomplete="new-password"
						required
						data-testid="password-confirmation"
					/>
					<ErrorAlert v-if="error" class="mb-4">{{ error }}</ErrorAlert>
					<VBtn type="submit" color="primary" variant="flat" :loading="loading" data-testid="reset-password">
						{{ t("pages.recovery.submitNewCredential") }}
					</VBtn>
				</VForm>
				<VForm v-else-if="!token" @submit.prevent="requestRecovery">
					<p class="mb-4">{{ t("pages.recovery.requestIntro") }}</p>
					<VTextField
						v-model="username"
						:label="t('pages.recovery.username')"
						variant="outlined"
						autocomplete="username"
						required
						data-testid="username"
					/>
					<ErrorAlert v-if="error" class="mb-4">{{ error }}</ErrorAlert>
					<VBtn type="submit" color="primary" variant="flat" :loading="loading" data-testid="request-recovery">
						{{ t("pages.recovery.requestSubmit") }}
					</VBtn>
				</VForm>
			</VCardText>
			<VCardActions class="px-6 pb-6 px-sm-8 pb-sm-8 pt-0">
				<VBtn variant="text" to="/login">{{ t("pages.recovery.backToLogin") }}</VBtn>
			</VCardActions>
		</VCard>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { $axios } from "@/utils/api";
import { ErrorAlert } from "@ui-alert";
import { DefaultWireframe } from "@ui-layout";
import { isAxiosError } from "axios";
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ token?: string }>();
const { t } = useI18n();
const username = ref("");
const password = ref("");
const passwordConfirmation = ref("");
const loading = ref(false);
const error = ref("");
const complete = ref(false);
const tokenChecked = ref(false);
const tokenValid = ref(false);
const tokenCheckFailed = ref(false);
const passwordPattern = /^(?=.*[A-Z])(?=.*\d)(?=.*[a-z])(?=.*[-_!<>§$%&/()=?\\;:,.#+*~'])\S.{6,253}\S$/;

const validatePassword = (value: string) => passwordPattern.test(value) || t("pages.recovery.credentialRequirements");

const requestRecovery = async () => {
	loading.value = true;
	error.value = "";
	try {
		await $axios.post("/v3/password-recovery", { username: username.value });
		complete.value = true;
	} catch {
		error.value = t("pages.recovery.genericError");
	} finally {
		loading.value = false;
	}
};

const resetPassword = async () => {
	error.value = "";
	if (!passwordPattern.test(password.value)) {
		error.value = t("pages.recovery.credentialRequirements");
		return;
	}
	if (password.value !== passwordConfirmation.value) {
		error.value = t("pages.recovery.credentialsDoNotMatch");
		return;
	}
	loading.value = true;
	try {
		await $axios.post("/v3/password-recovery/reset", { token: props.token, password: password.value });
		window.location.assign("/login");
	} catch (failure) {
		if (isAxiosError(failure) && failure.response?.status === 400) {
			tokenValid.value = false;
			error.value = t("pages.recovery.invalidLink");
		} else {
			error.value = t("pages.recovery.genericError");
		}
	} finally {
		loading.value = false;
	}
};

onMounted(async () => {
	if (!props.token) return;
	try {
		const result = await $axios.get<{ valid: boolean }>(`/v3/password-recovery/${encodeURIComponent(props.token)}`);
		tokenValid.value = result.data.valid;
	} catch {
		tokenCheckFailed.value = true;
	} finally {
		tokenChecked.value = true;
	}
});
</script>

<style lang="scss" scoped>
.recovery-card {
	width: 100%;
}

.recovery-guidance,
.password-guidance {
	padding-inline-start: 1.5rem;
}

.recovery-guidance li + li {
	margin-block-start: 0.75rem;
}
</style>

<template>
	<DefaultWireframe :headline="t('pages.recovery.title')" max-width="short">
		<VCard class="recovery-card" rounded="lg" variant="outlined">
			<VCardText class="pa-6 pa-sm-8">
				<template v-if="complete">
					<div ref="confirmation" tabindex="-1">
						<VAlert class="mb-6" role="status" type="success" variant="tonal">
							{{ t("pages.recovery.requestConfirmation") }}
						</VAlert>
					</div>
					<h2 class="text-h6 mb-3">{{ t("pages.recovery.troubleshootingTitle") }}</h2>
					<ul class="recovery-guidance">
						<li>{{ t("pages.recovery.correctLogin") }}</li>
						<li>{{ t("pages.recovery.completeRegistration") }}</li>
						<li>{{ t("pages.recovery.externalCredentials") }}</li>
						<li>{{ t("pages.recovery.changedEmail") }}</li>
					</ul>
				</template>
				<output v-else-if="token !== undefined && !tokenChecked" class="d-flex align-center ga-3">
					<VProgressCircular indeterminate color="primary" :size="24" aria-hidden="true" />
					{{ t("pages.recovery.checking") }}
				</output>
				<template v-else-if="tokenChecked && tokenCheckFailed">
					<ErrorAlert class="mb-4">{{ t("pages.recovery.genericError") }}</ErrorAlert>
					<VBtn color="primary" variant="flat" to="/pwrecovery">
						{{ t("pages.recovery.requestAnother") }}
					</VBtn>
				</template>
				<template v-else-if="tokenChecked && !tokenValid">
					<VAlert class="mb-6" type="warning" variant="tonal">
						{{ t("pages.recovery.invalidLink") }}
					</VAlert>
					<VBtn color="primary" variant="flat" to="/pwrecovery">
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
import { PasswordRecoveryApiFactory } from "@api-server";
import { ErrorAlert } from "@ui-alert";
import { DefaultWireframe } from "@ui-layout";
import { isAxiosError } from "axios";
import { nextTick, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

const props = defineProps<{ token?: string }>();
const { t } = useI18n();
const recoveryApi = PasswordRecoveryApiFactory(undefined, "/v3", $axios);
const confirmation = ref<HTMLElement>();
let generation = 0;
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
	const current = generation;
	loading.value = true;
	error.value = "";
	try {
		await recoveryApi.passwordRecoveryControllerRequestRecovery({ username: username.value });
		if (current !== generation) return;
		complete.value = true;
		await nextTick();
		confirmation.value?.focus();
	} catch {
		if (current !== generation) return;
		error.value = t("pages.recovery.genericError");
	} finally {
		if (current === generation) loading.value = false;
	}
};

const resetPassword = async () => {
	const token = props.token;
	if (!token) return;
	const current = generation;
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
		await recoveryApi.passwordRecoveryControllerResetPassword({ token, password: password.value });
		if (current !== generation) return;
		window.location.assign("/login");
	} catch (failure) {
		if (current !== generation) return;
		if (isAxiosError(failure) && failure.response?.status === 400) {
			tokenValid.value = false;
			error.value = t("pages.recovery.invalidLink");
		} else {
			error.value = t("pages.recovery.genericError");
		}
	} finally {
		if (current === generation) loading.value = false;
	}
};

watch(
	() => props.token,
	async (token, _, onCleanup) => {
		const current = ++generation;
		onCleanup(() => {
			generation++;
		});
		complete.value = false;
		loading.value = false;
		tokenValid.value = false;
		tokenChecked.value = false;
		tokenCheckFailed.value = false;
		username.value = "";
		password.value = "";
		passwordConfirmation.value = "";
		error.value = "";
		if (token === undefined) return;
		if (window.location.hash) {
			window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
		}
		if (!/^[A-Za-z0-9_-]+$/.test(token)) {
			tokenChecked.value = true;
			return;
		}
		try {
			const result = await recoveryApi.passwordRecoveryControllerValidateToken({ token });
			if (generation === current) tokenValid.value = result.data.valid;
		} catch {
			if (generation === current) tokenCheckFailed.value = true;
		} finally {
			if (generation === current) tokenChecked.value = true;
		}
	},
	{ immediate: true }
);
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

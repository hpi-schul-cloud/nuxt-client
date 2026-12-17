<template>
	<DefaultWireframe :headline="t('pages.passwordRecovery.title')" max-width="short">
		<VCard class="pa-6">
			<template v-if="complete">
				<p>{{ t("pages.passwordRecovery.requestConfirmation") }}</p>
				<VBtn class="mt-4" variant="text" to="/login">
					{{ t("pages.passwordRecovery.backToLogin") }}
				</VBtn>
			</template>
			<template v-else-if="token && tokenChecked && tokenCheckFailed">
				<ErrorAlert class="mb-4">{{ t("pages.passwordRecovery.genericError") }}</ErrorAlert>
				<VBtn color="primary" to="/password-recovery">
					{{ t("pages.passwordRecovery.requestAnother") }}
				</VBtn>
			</template>
			<template v-else-if="token && tokenChecked && !tokenValid">
				<p>{{ t("pages.passwordRecovery.invalidLink") }}</p>
				<VBtn class="mt-4" color="primary" to="/password-recovery">
					{{ t("pages.passwordRecovery.requestAnother") }}
				</VBtn>
			</template>
			<VForm v-else-if="token && tokenValid" @submit.prevent="resetPassword">
				<VTextField
					v-model="password"
					:label="t('pages.passwordRecovery.newPassword')"
					:rules="[validatePassword]"
					type="password"
					autocomplete="new-password"
					required
					data-testid="password"
				/>
				<VTextField
					v-model="passwordConfirmation"
					:label="t('pages.passwordRecovery.confirmPassword')"
					type="password"
					autocomplete="new-password"
					required
					data-testid="password-confirmation"
				/>
				<ErrorAlert v-if="error" class="mb-4">{{ error }}</ErrorAlert>
				<VBtn type="submit" color="primary" :loading="loading" data-testid="reset-password">
					{{ t("pages.passwordRecovery.submitNewPassword") }}
				</VBtn>
			</VForm>
			<VForm v-else-if="!token" @submit.prevent="requestRecovery">
				<p class="mb-4">{{ t("pages.passwordRecovery.requestIntro") }}</p>
				<VTextField
					v-model="username"
					:label="t('pages.passwordRecovery.username')"
					autocomplete="username"
					required
					data-testid="username"
				/>
				<ErrorAlert v-if="error" class="mb-4">{{ error }}</ErrorAlert>
				<VBtn type="submit" color="primary" :loading="loading" data-testid="request-recovery">
					{{ t("pages.passwordRecovery.requestSubmit") }}
				</VBtn>
			</VForm>
			<div v-if="!complete" class="mt-6">
				<VBtn variant="text" to="/login">{{ t("pages.passwordRecovery.backToLogin") }}</VBtn>
			</div>
		</VCard>
	</DefaultWireframe>
</template>

<script setup lang="ts">
import { isAxiosError } from "axios";
import { $axios } from "@/utils/api";
import { ErrorAlert } from "@ui-alert";
import { DefaultWireframe } from "@ui-layout";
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
const passwordPattern = /^(?=.*[A-Z])(?=.*\d)(?=.*[a-z])(?=.*[-_!<>§$%&[/]()=?\\;:,.#+*~'])\S.{6,253}\S$/;

const validatePassword = (value: string) =>
	passwordPattern.test(value) || t("pages.passwordRecovery.passwordRequirements");

const requestRecovery = async () => {
	loading.value = true;
	error.value = "";
	try {
		await $axios.post("/v3/password-recovery", { username: username.value });
		complete.value = true;
	} catch {
		error.value = t("pages.passwordRecovery.genericError");
	} finally {
		loading.value = false;
	}
};

const resetPassword = async () => {
	error.value = "";
	if (!passwordPattern.test(password.value)) {
		error.value = t("pages.passwordRecovery.passwordRequirements");
		return;
	}
	if (password.value !== passwordConfirmation.value) {
		error.value = t("pages.passwordRecovery.passwordsDoNotMatch");
		return;
	}
	loading.value = true;
	try {
		await $axios.post("/v3/password-recovery/reset", { token: props.token, password: password.value });
		window.location.assign("/login");
	} catch (failure) {
		if (isAxiosError(failure) && failure.response?.status === 400) {
			tokenValid.value = false;
			error.value = t("pages.passwordRecovery.invalidLink");
		} else {
			error.value = t("pages.passwordRecovery.genericError");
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

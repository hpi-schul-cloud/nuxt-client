<template>
	<VForm
		ref="formRef"
		validate-on="invalid-input"
		:data-testid="`help-contact-form-${type}`"
		@submit.prevent="onSubmit"
	>
		<h3 class="text-h4 mt-4">{{ t("pages.help.contact.problemArea.title") }}</h3>
		<p>{{ t("pages.help.contact.problemArea.subtitle", { themeTitle }) }}</p>
		<VSelect
			v-model="problemArea"
			:items="problemAreaItems"
			:label="`${t('pages.help.contact.problemArea.label')} ${requiredLabel}`"
			:hint="t('pages.help.contact.problemArea.hint')"
			:rules="[isNotEmptyList]"
			:data-testid="type === 'problem' ? 'select-problem' : 'select-wish'"
			persistent-hint
			multiple
			chips
			closable-chips
		/>

		<template v-if="type === 'problem'">
			<h3 class="text-h5 mt-6">{{ t("pages.help.contact.knownProblems.title") }}</h3>
			<p>{{ t("pages.help.contact.knownProblems.text") }} {{ t("pages.help.contact.knownProblems.statusPage") }}</p>
			<iframe
				:src="`${CONFLUENCE_BASE_URL}/display/SCDOK/Bekannte+Fehler+in+der+Cloud+und+ihre+Behebung?frameable=true`"
				:title="t('pages.help.contact.knownProblems.title')"
				class="help-known-problems-frame"
			/>
		</template>

		<h3 class="text-h4 mt-6">{{ t("pages.help.contact.support.title") }}</h3>
		<p>
			{{ type === "problem" ? t("pages.help.contact.support.subtitle") : t("pages.help.contact.support.subtitleWish") }}
		</p>

		<template v-if="type === 'problem'">
			<VTextField
				v-model="subject"
				v-input-attrs="{ 'data-testid': 'bug_headline', name: 'subject' }"
				:label="`${t('pages.help.contact.problem.subject')} ${requiredLabel}`"
				:rules="[isNonEmptyString()]"
			/>
			<VTextarea
				v-model="problemDescription"
				v-input-attrs="{ 'data-testid': 'bug_description', name: 'problemDescription' }"
				:label="`${t('pages.help.contact.problem.description')} ${requiredLabel}`"
				:rules="[isNonEmptyString()]"
				rows="8"
			/>
			<VTextField
				v-model="device"
				v-input-attrs="{ 'data-testid': 'bug_device', name: 'device' }"
				:label="t('pages.help.contact.problem.device')"
				:placeholder="t('pages.help.contact.devicePlaceholder')"
			/>
		</template>

		<template v-else>
			<VTextField
				id="wishTitle"
				v-model="subject"
				v-input-attrs="{ name: 'subject' }"
				:label="`${t('pages.help.contact.wish.subject')} ${requiredLabel}`"
				:rules="[isNonEmptyString()]"
			/>
			<VTextField
				v-model="role"
				v-input-attrs="{ name: 'role' }"
				:label="`${t('pages.help.contact.wish.role')} ${requiredLabel}`"
				:placeholder="t('pages.help.contact.wish.rolePlaceholder')"
				:rules="[isNonEmptyString()]"
			/>
			<VTextarea
				v-model="desire"
				v-input-attrs="{ name: 'desire' }"
				:label="`${t('pages.help.contact.wish.desire')} ${requiredLabel}`"
				:placeholder="t('pages.help.contact.wish.desirePlaceholder')"
				:rules="[isNonEmptyString()]"
				rows="4"
			/>
			<VTextarea
				v-model="benefit"
				v-input-attrs="{ name: 'benefit' }"
				:label="`${t('pages.help.contact.wish.benefit')} ${requiredLabel}`"
				:placeholder="t('pages.help.contact.wish.benefitPlaceholder')"
				:rules="[isNonEmptyString()]"
				rows="4"
			/>
			<VTextarea
				v-model="acceptanceCriteria"
				v-input-attrs="{ name: 'acceptanceCriteria' }"
				:label="t('pages.help.contact.wish.acceptanceCriteria')"
				:placeholder="t('pages.help.contact.wish.acceptanceCriteriaPlaceholder')"
				rows="4"
			/>
			<VTextField
				v-model="device"
				v-input-attrs="{ name: 'device' }"
				:label="t('pages.help.contact.wish.device')"
				:placeholder="t('pages.help.contact.devicePlaceholder')"
			/>
		</template>

		<VTextField
			v-model="replyEmail"
			v-input-attrs="{ 'data-testid': type === 'problem' ? 'bug_email' : 'wish_email', name: 'replyEmail' }"
			type="email"
			:label="`${t('pages.help.contact.replyEmail')} ${requiredLabel}`"
			:placeholder="t('pages.help.contact.replyEmailPlaceholder')"
			:rules="[isNonEmptyString(), isValidEmail()]"
		/>

		<fieldset class="help-consent mb-4">
			<legend>{{ t("pages.help.contact.consent.legend") }}</legend>
			<VCheckbox v-model="consent" :data-testid="`${type}-consent`" hide-details>
				<template #label>
					<RenderHTML
						:html="type === 'problem' ? t('pages.help.contact.consent.problem') : t('pages.help.contact.consent.wish')"
					/>
				</template>
			</VCheckbox>
		</fieldset>

		<VFileInput
			v-model="files"
			:label="t('pages.help.contact.files', { maxSize: MAX_TOTAL_FILE_SIZE_MB })"
			accept="image/*,video/*,application/msword,application/pdf"
			:rules="[isWithinTotalFileSize]"
			:data-testid="`${type}-files`"
			multiple
			chips
		/>

		<div class="d-flex justify-end">
			<VBtn
				:id="type === 'problem' ? 'bug_submit' : 'wish_submit'"
				:data-testid="type === 'problem' ? 'bug_submit' : 'wish_submit'"
				type="submit"
				color="primary"
				variant="flat"
				:loading="loading"
			>
				{{ t("pages.help.contact.submit") }}
			</VBtn>
		</div>
	</VForm>
</template>

<script setup lang="ts">
import { helpdeskProblemAreas } from "./help-content";
import { vInputAttrs } from "@/directives/inputAttrs.directive";
import { useAppStoreRefs } from "@data-app";
import { useEnvConfig } from "@data-env";
import { CONFLUENCE_BASE_URL, HelpdeskMessageType } from "@data-help";
import { RenderHTML } from "@feature-render-html";
import { isNonEmptyString, isValidEmail } from "@util-validators";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { VForm } from "vuetify/components";

// limit of the helpdesk file validation in the server (HelpdeskFileValidationPipe: 5000 * 1024 bytes)
const MAX_TOTAL_FILE_SIZE_MB = 5;
const MAX_TOTAL_FILE_SIZE_BYTES = 5000 * 1024;

const props = defineProps<{ type: HelpdeskMessageType; loading?: boolean }>();

const emit = defineEmits<{ (e: "submit", formData: FormData): void }>();

const { t } = useI18n();
const { user } = useAppStoreRefs();

const themeTitle = computed(() => useEnvConfig().value.SC_TITLE);
const requiredLabel = computed(() => t("pages.help.contact.required"));

const problemAreaItems = computed(() =>
	helpdeskProblemAreas
		.map((area) => ({ value: area.value, title: t(area.titleKey) }))
		.sort((a, b) => a.title.localeCompare(b.title))
);

const formRef = ref<VForm | null>(null);
const problemArea = ref<string[]>([]);
const subject = ref("");
const problemDescription = ref("");
const role = ref("");
const desire = ref("");
const benefit = ref("");
const acceptanceCriteria = ref("");
const device = ref("");
const replyEmail = ref(user.value?.email ?? "");
const consent = ref(true);
const files = ref<File[]>([]);

const isNotEmptyList = (value: string[]) => value.length > 0 || t("pages.help.contact.problemArea.required");

const isWithinTotalFileSize = (value: File[] | File | null | undefined) => {
	const selectedFiles = Array.isArray(value) ? value : value ? [value] : [];
	const totalSize = selectedFiles.reduce((sum, file) => sum + file.size, 0);

	return (
		totalSize <= MAX_TOTAL_FILE_SIZE_BYTES || t("pages.help.contact.filesTooBig", { maxSize: MAX_TOTAL_FILE_SIZE_MB })
	);
};

const buildFormData = (): FormData => {
	const formData = new FormData();
	formData.append("supportType", props.type);
	formData.append("subject", subject.value);
	formData.append("replyEmail", replyEmail.value);
	problemArea.value.forEach((area) => formData.append("problemArea[]", area));
	if (device.value) formData.append("device", device.value);
	if (consent.value) formData.append("consent", "true");

	if (props.type === "problem") {
		formData.append("problemDescription", problemDescription.value);
	} else {
		formData.append("role", role.value);
		formData.append("desire", desire.value);
		formData.append("benefit", benefit.value);
		if (acceptanceCriteria.value) formData.append("acceptanceCriteria", acceptanceCriteria.value);
	}

	files.value.forEach((file) => formData.append("files", file));

	return formData;
};

const onSubmit = async () => {
	const result = await formRef.value?.validate();
	if (!result?.valid) return;

	emit("submit", buildFormData());
};
</script>

<style scoped>
.help-known-problems-frame {
	width: 100%;
	height: 400px;
	border: none;
}

.help-consent {
	border: none;
}
</style>

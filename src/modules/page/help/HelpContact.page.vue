<template>
	<HelpFrame
		:breadcrumbs="breadcrumbs"
		:title="t('pages.help.contact.title')"
		:with-search="false"
		width="text"
		testid="help-contact-page"
	>
		<!--
			Contact assistant. Rationale: docs/help/DESIGN_DECISIONS.md („Kontaktseite“).
			1. Choose type (problem or idea) → 2. describe, with matching help shown → 3. reply address, device, send.
			Sending requires login (server: JwtAuthentication). The draft is kept for the session.
		-->
		<section v-if="sentTo !== null" class="help-contact-done" aria-live="polite" data-testid="help-contact-sent">
			<VIcon :icon="mdiCheckCircleOutline" color="success" size="48" class="mb-3" />
			<h1 ref="doneHeading" tabindex="-1" class="text-h4 font-weight-bold mb-2">
				{{ t("pages.help.contact.sent.title") }}
			</h1>
			<p class="mb-1">{{ t("pages.help.contact.sent.text") }}</p>
			<p v-if="sentTo" class="text-medium-emphasis mb-6">{{ t("pages.help.contact.sent.reply", { email: sentTo }) }}</p>
			<div class="d-flex flex-wrap justify-center ga-3">
				<VBtn color="primary" variant="flat" :to="HELP_ROUTE">{{ t("pages.help.contact.sent.home") }}</VBtn>
				<VBtn variant="outlined" data-testid="help-contact-again" @click="startOver">
					{{ t("pages.help.contact.sent.again") }}
				</VBtn>
			</div>
		</section>

		<template v-else>
			<h1 class="text-h4 font-weight-bold mb-1" data-testid="help-contact-title">
				{{ t("pages.help.contact.title") }}
			</h1>
			<p class="text-medium-emphasis mb-6">{{ t("pages.help.contact.intro") }}</p>

			<VAlert
				v-if="!isLoggedIn"
				type="info"
				variant="tonal"
				class="mb-6"
				:icon="mdiInformationOutline"
				data-testid="help-contact-login-hint"
			>
				{{ t("pages.help.contact.login.text") }}
				<template #append>
					<VBtn variant="text" color="primary" :href="loginUrl" :prepend-icon="mdiLogin">
						{{ t("pages.help.contact.login.button") }}
					</VBtn>
				</template>
			</VAlert>

			<!-- Reference right at the top, so it is visible that the unit is sent along -->
			<div v-if="contextUnit" class="help-contact-context mb-6" data-testid="help-contact-context">
				<VIcon :icon="mdiLinkVariant" size="18" />
				<span>{{ t("pages.help.contact.context.label", { title: contextUnit.title }) }}</span>
				<VBtn
					:icon="mdiClose"
					size="x-small"
					variant="text"
					:aria-label="t('pages.help.contact.context.remove')"
					data-testid="help-contact-context-remove"
					@click="draft.from = ''"
				/>
			</div>

			<VForm ref="form" validate-on="submit lazy" @submit.prevent="submit">
				<!-- 1. Type -->
				<fieldset class="help-contact-step">
					<legend class="help-contact-step__title">
						<span class="help-contact-step__no" aria-hidden="true">1</span>
						{{ t("pages.help.contact.step.type") }}
					</legend>
					<div class="help-contact-types">
						<label
							v-for="option in typeOptions"
							:key="option.value"
							class="help-contact-type"
							:class="{ 'help-contact-type--active': draft.type === option.value }"
							:data-testid="`help-contact-type-${option.value}`"
						>
							<input
								v-model="draft.type"
								type="radio"
								name="help-contact-type"
								:value="option.value"
								class="help-contact-type__input"
							/>
							<VIcon :icon="option.icon" size="28" class="help-contact-type__icon" />
							<span>
								<span class="help-contact-type__title">{{ option.title }}</span>
								<span class="help-contact-type__text">{{ option.text }}</span>
							</span>
						</label>
					</div>
				</fieldset>

				<template v-if="draft.type">
					<!-- 2. Describe -->
					<section class="help-contact-step" aria-labelledby="help-contact-step-2">
						<h2 id="help-contact-step-2" class="help-contact-step__title">
							<span class="help-contact-step__no" aria-hidden="true">2</span>
							{{ t("pages.help.contact.step.describe") }}
						</h2>

						<VTextField
							v-model="draft.subject"
							:label="isWish ? t('pages.help.contact.subject.wish') : t('pages.help.contact.subject.problem')"
							:placeholder="
								isWish
									? t('pages.help.contact.subject.wish.placeholder')
									: t('pages.help.contact.subject.problem.placeholder')
							"
							:rules="[required]"
							counter="120"
							maxlength="120"
							persistent-placeholder
							data-testid="help-contact-subject"
						/>

						<div class="help-contact-suggest" aria-live="polite">
							<VCard
								v-if="suggestions.length"
								variant="flat"
								class="help-contact-suggest__box pa-4 mb-5"
								data-testid="help-contact-suggestions"
							>
								<div class="d-flex align-center ga-2 mb-2">
									<VIcon :icon="mdiLightbulbOnOutline" color="primary" size="20" />
									<strong>{{ t("pages.help.contact.suggestions.title") }}</strong>
								</div>
								<ul class="help-contact-suggest__list">
									<li v-for="hit in suggestions" :key="hit.unit.id">
										<a
											:href="unitPath(hit.unit.id, hit.section?.id)"
											target="_blank"
											rel="noopener"
											data-testid="help-contact-suggestion"
											@click="trackSuggestion(hit.unit.id)"
										>
											<span class="font-weight-bold" :lang="hit.unit.lang">{{ hit.unit.title }}</span>
											<VIcon :icon="mdiOpenInNew" size="14" class="ml-1" />
											<span class="d-sr-only">{{ t("pages.help.contact.suggestions.newTab") }}</span>
											<span class="d-block text-body-2 text-medium-emphasis" :lang="hit.unit.lang">
												{{ hit.unit.summary }}
											</span>
										</a>
									</li>
								</ul>
							</VCard>
						</div>

						<fieldset
							class="help-contact-areas mb-5"
							:aria-describedby="areaError ? 'help-contact-area-error' : undefined"
						>
							<legend class="help-contact-label">
								{{ t("pages.help.contact.area.label") }}
								<span class="text-medium-emphasis font-weight-regular">{{ t("pages.help.contact.area.hint") }}</span>
							</legend>
							<div class="help-contact-areas__list">
								<label
									v-for="area in areaOptions"
									:key="area.value"
									class="help-contact-chip"
									:class="{ 'help-contact-chip--active': draft.areas.includes(area.value) }"
									data-testid="help-contact-area"
								>
									<input
										v-model="draft.areas"
										type="checkbox"
										:value="area.value"
										class="help-contact-chip__input"
										@change="areaTouched = true"
									/>
									{{ area.label }}
								</label>
							</div>
							<p
								v-if="areaError"
								id="help-contact-area-error"
								class="text-error text-body-2 mt-2 mb-0"
								data-testid="help-contact-area-error"
							>
								{{ t("pages.help.contact.area.required") }}
							</p>
						</fieldset>

						<template v-if="!isWish">
							<VTextarea
								v-model="draft.goal"
								:label="t('pages.help.contact.problem.goal')"
								:placeholder="t('pages.help.contact.problem.goal.placeholder')"
								rows="2"
								auto-grow
								persistent-placeholder
								data-testid="help-contact-goal"
							/>
							<VTextarea
								v-model="draft.happened"
								:label="t('pages.help.contact.problem.happened')"
								:placeholder="t('pages.help.contact.problem.happened.placeholder')"
								:rules="[required]"
								rows="3"
								auto-grow
								persistent-placeholder
								data-testid="help-contact-happened"
							/>
							<VTextField
								v-model="draft.since"
								:label="t('pages.help.contact.problem.since')"
								:placeholder="t('pages.help.contact.problem.since.placeholder')"
								persistent-placeholder
								data-testid="help-contact-since"
							/>
						</template>

						<template v-else>
							<p class="text-body-2 text-medium-emphasis mb-3">{{ t("pages.help.contact.wish.intro") }}</p>
							<VTextField
								v-model="draft.role"
								:label="t('pages.help.contact.wish.role')"
								:placeholder="t('pages.help.contact.wish.role.placeholder')"
								:rules="[required]"
								persistent-placeholder
								data-testid="help-contact-role"
							/>
							<VTextarea
								v-model="draft.desire"
								:label="t('pages.help.contact.wish.desire')"
								:placeholder="t('pages.help.contact.wish.desire.placeholder')"
								:rules="[required]"
								rows="2"
								auto-grow
								persistent-placeholder
								data-testid="help-contact-desire"
							/>
							<VTextarea
								v-model="draft.benefit"
								:label="t('pages.help.contact.wish.benefit')"
								:placeholder="t('pages.help.contact.wish.benefit.placeholder')"
								:rules="[required]"
								rows="2"
								auto-grow
								persistent-placeholder
								data-testid="help-contact-benefit"
							/>
							<VTextarea
								v-model="draft.criteria"
								:label="t('pages.help.contact.wish.criteria')"
								:placeholder="t('pages.help.contact.wish.criteria.placeholder')"
								rows="2"
								auto-grow
								persistent-placeholder
								data-testid="help-contact-criteria"
							/>
						</template>

						<VFileInput
							v-model="files"
							:label="t('pages.help.contact.files.label')"
							:hint="t('pages.help.contact.files.hint')"
							:accept="HELP_CONTACT_ACCEPT"
							:rules="[filesRule]"
							persistent-hint
							multiple
							chips
							show-size
							class="mt-2"
							data-testid="help-contact-files"
						/>
					</section>

					<!-- 3. Send -->
					<section class="help-contact-step" aria-labelledby="help-contact-step-3">
						<h2 id="help-contact-step-3" class="help-contact-step__title">
							<span class="help-contact-step__no" aria-hidden="true">3</span>
							{{ t("pages.help.contact.step.send") }}
						</h2>

						<VTextField
							v-model="draft.email"
							type="email"
							autocomplete="email"
							:label="t('pages.help.contact.email.label')"
							:rules="[required, validEmail]"
							data-testid="help-contact-email"
						/>
						<VTextField
							v-model="draft.device"
							:label="t('pages.help.contact.device.label')"
							:placeholder="t('pages.help.contact.device.placeholder')"
							persistent-placeholder
							data-testid="help-contact-device"
						/>

						<VCard variant="flat" class="help-contact-consent pa-4 mb-4">
							<VCheckbox
								v-model="draft.consent"
								:label="t('pages.help.contact.consent.label')"
								hide-details
								density="compact"
								data-testid="help-contact-consent"
							/>
							<p class="text-body-2 text-medium-emphasis mb-0 ml-10">
								{{ t("pages.help.contact.consent.text") }}
								<span v-if="detectedText" class="d-block mt-1" data-testid="help-contact-detected">
									{{ t("pages.help.contact.consent.detected", { info: detectedText }) }}
								</span>
							</p>
						</VCard>

						<p class="d-flex align-start ga-2 text-body-2 mb-5">
							<VIcon :icon="mdiShieldCheckOutline" size="18" class="mt-1" />
							{{ t("pages.help.contact.privacy") }}
						</p>

						<VAlert
							v-if="sendError"
							type="error"
							variant="tonal"
							class="mb-4"
							:icon="mdiAlertCircleOutline"
							data-testid="help-contact-error"
						>
							{{ sendError }}
						</VAlert>

						<VBtn
							v-if="isLoggedIn"
							type="submit"
							color="primary"
							variant="flat"
							size="large"
							:loading="sending"
							:prepend-icon="mdiEmailOutline"
							data-testid="help-contact-submit"
						>
							{{ t("pages.help.contact.submit") }}
						</VBtn>
						<VBtn
							v-else
							color="primary"
							variant="flat"
							size="large"
							:href="loginUrl"
							:prepend-icon="mdiLogin"
							data-testid="help-contact-login"
						>
							{{ t("pages.help.contact.submit.login") }}
						</VBtn>
					</section>
				</template>
			</VForm>
		</template>
	</HelpFrame>
</template>

<script setup lang="ts">
import HelpFrame from "./HelpFrame.vue";
import { getLoginUrlWithRedirect } from "@/router/login-redirect-url";
import { useAppStore } from "@data-app";
import {
	areaForTopic,
	areaLabelKey,
	buildProblemDescription,
	detectDevice,
	formatMegabytes,
	HELP_CONTACT_ACCEPT,
	HELP_CONTACT_AREAS,
	HELP_CONTACT_MAX_BYTES,
	type HelpContactArea,
	type HelpContactMessage,
	type HelpContactType,
	type HelpSearchHit,
	isAllowedAttachment,
	roleKeyForAudience,
	sendHelpdeskMessage,
	totalBytes,
	useHelpCenterStore,
} from "@data-help";
import { HELP_ROUTE, unitPath } from "@feature-help";
import {
	mdiAlertCircleOutline,
	mdiCheckCircleOutline,
	mdiClose,
	mdiEmailOutline,
	mdiInformationOutline,
	mdiLightbulbOnOutline,
	mdiLinkVariant,
	mdiLogin,
	mdiOpenInNew,
	mdiShieldCheckOutline,
} from "@icons/material";
import type { Breadcrumb } from "@ui-layout";
import { useSessionStorage, watchDebounced } from "@vueuse/core";
import { isAxiosError } from "axios";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import type { VForm } from "vuetify/components";

const { t } = useI18n();
const store = useHelpCenterStore();
const app = useAppStore();
const route = useRoute();

const isLoggedIn = computed(() => app.isLoggedIn);
const loginUrl = computed(() => getLoginUrlWithRedirect(route.fullPath));

// ---------- Draft (kept when logging in and when opening a help item; attachments are not)

type Draft = {
	type: HelpContactType | "";
	from: string;
	subject: string;
	areas: HelpContactArea[];
	goal: string;
	happened: string;
	since: string;
	role: string;
	desire: string;
	benefit: string;
	criteria: string;
	email: string;
	device: string;
	consent: boolean;
};
const emptyDraft = (): Draft => ({
	type: "",
	from: "",
	subject: "",
	areas: [],
	goal: "",
	happened: "",
	since: "",
	role: "",
	desire: "",
	benefit: "",
	criteria: "",
	email: "",
	device: "",
	consent: true,
});
const draft = useSessionStorage<Draft>("svs.help.contact.draft", emptyDraft(), { mergeDefaults: true });
const files = ref<File[]>([]);
const isWish = computed(() => draft.value.type === "wish");

/** Prefill from the URL (?type=, ?from=), login and own role; entries from the draft take precedence */
const prefill = () => {
	const d = draft.value;
	const type = route.query.type;
	if (!d.type && (type === "problem" || type === "wish")) d.type = type;
	const from = route.query.from;
	if (typeof from === "string" && from) {
		d.from = from;
		// coming from a help unit, it is almost always about a problem
		if (!d.type) d.type = "problem";
	}
	if (!d.email && app.user?.email) d.email = app.user.email;
	const roleKey = roleKeyForAudience(store.userAudience);
	if (!d.role && roleKey && app.isLoggedIn) d.role = t(roleKey);
};
onMounted(prefill);

const contextUnit = computed(() => (draft.value.from ? store.repo?.unit(draft.value.from) : undefined));
watch(
	contextUnit,
	(unit) => {
		const area = areaForTopic(unit?.topic);
		if (area && !draft.value.areas.length) draft.value.areas = [area];
	},
	{ immediate: true }
);

// ---------- Selection

const typeOptions = computed(() => [
	{
		value: "problem" as const,
		icon: mdiAlertCircleOutline,
		title: t("pages.help.contact.type.problem"),
		text: t("pages.help.contact.type.problem.text"),
	},
	{
		value: "wish" as const,
		icon: mdiLightbulbOnOutline,
		title: t("pages.help.contact.type.wish"),
		text: t("pages.help.contact.type.wish.text"),
	},
]);

const areaOptions = computed(() =>
	HELP_CONTACT_AREAS.map((value) => ({ value, label: t(areaLabelKey(value)) })).sort((a, b) =>
		a.label.localeCompare(b.label)
	)
);
const areaTouched = ref(false);
const triedSubmit = ref(false);
const areaError = computed(() => (areaTouched.value || triedSubmit.value) && draft.value.areas.length === 0);

// ---------- Matching help while writing

const suggestions = ref<HelpSearchHit[]>([]);
watchDebounced(
	() => [draft.value.subject, draft.value.type] as const,
	async ([subject]) => {
		const query = subject.trim();
		if (query.length < 3) {
			suggestions.value = [];
			return;
		}
		await store.ensureSearch();
		suggestions.value = store.search(query, { limit: 3, useAudience: false });
	},
	{ debounce: 300, immediate: true }
);
const trackSuggestion = (unit: string) =>
	store.track({ name: "help_contact_suggestion_click", unit, type: isWish.value ? "wish" : "problem" });

// ---------- Device

const detectedText = computed(() => {
	const ua = globalThis.navigator?.userAgent ?? "";
	if (!ua) return "";
	const info = detectDevice(ua);
	return [
		info.browser && [info.browser, info.browserVersion].filter(Boolean).join(" "),
		info.os,
		t(`pages.help.contact.device.${info.deviceType}`),
	]
		.filter(Boolean)
		.join(" · ");
});

// ---------- Validation

const required = (v: string) => (v ?? "").trim() !== "" || t("pages.help.contact.required");
const validEmail = (v: string) =>
	/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v ?? "").trim()) || t("pages.help.contact.email.invalid");
const filesRule = (list: File[] | File | null | undefined) => {
	const all = Array.isArray(list) ? list : list ? [list] : [];
	if (all.some((f) => !isAllowedAttachment(f))) return t("pages.help.contact.files.type");
	const size = totalBytes(all);
	if (size > HELP_CONTACT_MAX_BYTES) return t("pages.help.contact.files.tooLarge", { size: formatMegabytes(size) });
	return true;
};

// ---------- Sending

const form = ref<InstanceType<typeof VForm> | null>(null);
const sending = ref(false);
const sendError = ref("");
const sentTo = ref<string | null>(null);
const doneHeading = ref<HTMLElement | null>(null);

const contextText = computed(() =>
	contextUnit.value ? `${contextUnit.value.title} (${unitPath(contextUnit.value.id)})` : undefined
);

const toMessage = (): HelpContactMessage => {
	const d = draft.value;
	const common = {
		subject: d.subject,
		replyEmail: d.email,
		problemArea: [...d.areas],
		device: d.device,
		consent: d.consent,
		files: files.value,
	};
	if (d.type === "wish") {
		const criteria = [
			d.criteria.trim(),
			contextText.value ? `${t("pages.help.contact.description.context")}: ${contextText.value}` : "",
		]
			.filter(Boolean)
			.join("\n\n");
		return {
			...common,
			type: "wish",
			role: d.role,
			desire: d.desire,
			benefit: d.benefit,
			acceptanceCriteria: criteria,
		};
	}
	return {
		...common,
		type: "problem",
		problemDescription: buildProblemDescription(
			{ goal: d.goal, happened: d.happened, since: d.since },
			{
				goal: t("pages.help.contact.description.goal"),
				happened: t("pages.help.contact.description.happened"),
				since: t("pages.help.contact.description.since"),
				context: t("pages.help.contact.description.context"),
			},
			contextText.value
		),
	};
};

const submit = async () => {
	triedSubmit.value = true;
	const result = await form.value?.validate();
	if (!result?.valid || draft.value.areas.length === 0 || !draft.value.type) return;

	const message = toMessage();
	sending.value = true;
	sendError.value = "";
	try {
		await sendHelpdeskMessage(message);
		store.track({ name: "help_contact_sent", type: message.type, success: true, attachments: files.value.length });
		sentTo.value = message.replyEmail.trim();
		draft.value = emptyDraft();
		files.value = [];
		await nextTick();
		doneHeading.value?.focus();
	} catch (error) {
		store.track({ name: "help_contact_sent", type: message.type, success: false, attachments: files.value.length });
		const status = isAxiosError(error) ? error.response?.status : undefined;
		sendError.value =
			status === 400 && files.value.length ? t("pages.help.contact.error.files") : t("pages.help.contact.error");
	} finally {
		sending.value = false;
	}
};

const startOver = () => {
	sentTo.value = null;
	triedSubmit.value = false;
	areaTouched.value = false;
	prefill();
};

const breadcrumbs = computed<Breadcrumb[]>(() => [
	{ title: t("pages.help.title"), to: HELP_ROUTE },
	{ title: t("pages.help.contact.crumb"), disabled: true },
]);
</script>

<style lang="scss" scoped>
.help-contact-step {
	border: 0;
	margin: 0 0 32px;
	padding: 0;
	min-width: 0;
}

.help-contact-step__title {
	display: flex;
	align-items: center;
	gap: 12px;
	font-size: 1.25rem;
	font-weight: 700;
	margin-bottom: 16px;
	padding: 0;
}

.help-contact-step__no {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 32px;
	height: 32px;
	border-radius: 50%;
	background: rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-on-primary));
	font-size: 1rem;
	flex-shrink: 0;
}

.help-contact-types {
	display: grid;
	gap: 12px;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
}

.help-contact-type {
	position: relative;
	display: flex;
	align-items: flex-start;
	gap: 14px;
	padding: 18px;
	border-radius: 12px;
	border: 2px solid rgba(var(--v-theme-on-surface), 0.15);
	background: rgb(var(--v-theme-surface));
	cursor: pointer;
	transition:
		border-color 0.12s ease,
		background-color 0.12s ease;

	&:hover {
		border-color: rgb(var(--v-theme-primary));
	}

	&:has(:focus-visible) {
		outline: 2px solid rgb(var(--v-theme-primary));
		outline-offset: 2px;
	}
}

.help-contact-type--active {
	border-color: rgb(var(--v-theme-primary));
	background: rgb(var(--v-theme-primary-lighten));
}

.help-contact-type__input {
	position: absolute;
	opacity: 0;
	pointer-events: none;
}

.help-contact-type__icon {
	color: rgb(var(--v-theme-primary));
	margin-top: 2px;
}

.help-contact-type__title {
	display: block;
	font-weight: 700;
	font-size: 1.05rem;
}

.help-contact-type__text {
	display: block;
	font-size: 0.92rem;
	color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.help-contact-context {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	padding: 4px 4px 4px 12px;
	border-radius: 999px;
	background: rgba(var(--v-theme-on-surface), 0.06);
	font-size: 0.92rem;
}

.help-contact-suggest__box {
	background: rgb(var(--v-theme-primary-lighten));
	border-radius: 12px;
}

.help-contact-suggest__list {
	list-style: none;
	padding: 0;
	margin: 0;

	a {
		display: block;
		padding: 8px 0;
		color: rgb(var(--v-theme-on-surface));
		text-decoration: none;
		border-top: 1px solid rgba(var(--v-theme-on-surface), 0.1);

		&:hover .font-weight-bold {
			text-decoration: underline;
		}
	}

	li:first-child a {
		border-top: 0;
	}
}

.help-contact-areas {
	border: 0;
	padding: 0;
	margin-left: 0;
	margin-right: 0;
	min-width: 0;
}

.help-contact-label {
	font-weight: 700;
	margin-bottom: 10px;
	padding: 0;
}

.help-contact-areas__list {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.help-contact-chip {
	display: inline-flex;
	align-items: center;
	padding: 6px 14px;
	border-radius: 999px;
	border: 1px solid rgba(var(--v-theme-on-surface), 0.3);
	cursor: pointer;
	font-size: 0.92rem;
	user-select: none;

	&:hover {
		border-color: rgb(var(--v-theme-primary));
	}

	&:has(:focus-visible) {
		outline: 2px solid rgb(var(--v-theme-primary));
		outline-offset: 2px;
	}
}

.help-contact-chip--active {
	background: rgb(var(--v-theme-primary));
	border-color: rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-on-primary));
}

.help-contact-chip__input {
	position: absolute;
	opacity: 0;
	pointer-events: none;
}

.help-contact-consent {
	border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
	border-radius: 12px;
}

.help-contact-done {
	text-align: center;
	padding: 48px 0;

	h1:focus {
		outline: none;
	}
}
</style>

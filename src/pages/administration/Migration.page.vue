<template>
	<DefaultWireframe :headline="t('pages.administration.migration.title')" max-width="full">
		<VSnackbar
			v-if="businessError && businessError.statusCode !== '200'"
			:model-value="!!businessError"
			:timeout="errorTimeout"
			location="top center"
			color="error"
			data-testid="error-dialog"
		>
			{{ t("pages.administration.migration.error") }}
			<template #actions>
				<VBtn color="white" :icon="mdiClose" @click="resetBusinessError" />
			</template>
		</VSnackbar>

		<template #header>
			<h1>
				{{
					t("pages.administration.migration.title", {
						source: sourceSystemName,
						instance: instanceName,
					})
				}}
			</h1>
			<VStepper v-model="migrationStep" flat class="stepper">
				<VStepperHeader>
					<VStepperItem
						:complete="isMigrationFinished && isMaintenanceFinished"
						:value="1"
						color="primary"
						data-testid="migration_tutorial_head"
					>
						{{ t("pages.administration.migration.step1") }}
					</VStepperItem>
					<VDivider />
					<VStepperItem
						:complete="isMigrationFinished"
						:value="2"
						color="primary"
						data-testid="migration_importUsers_head"
					>
						{{ t("pages.administration.migration.step2") }}
					</VStepperItem>
					<VDivider />
					<VStepperItem :complete="isMigrationFinished" :value="3" color="primary" data-testid="migration_summary_head">
						{{ t("pages.administration.migration.step3") }}
					</VStepperItem>
					<VDivider />
					<VStepperItem
						:complete="isMigrationFinished && isMaintenanceFinished"
						:value="4"
						color="primary"
						data-testid="migration_finish_head"
					>
						{{ t("pages.administration.migration.step4") }}
					</VStepperItem>
					<VDivider />
					<VStepperItem
						:value="5"
						:complete="migrationStep === 5"
						color="primary"
						data-testid="migration_waitForSync_head"
					>
						{{ t("pages.administration.migration.step5") }}
					</VStepperItem>
				</VStepperHeader>
			</VStepper>
		</template>

		<div>
			<VStepper v-model="migrationStep" flat>
				<VStepperWindow :model-value="migrationStep">
					<VStepperWindowItem :value="1" data-testid="migration_tutorial">
						<VContainer>
							<VCard :ripple="false" elevation="2" class="pa-5 mb-10" color="grey-lighten-5">
								<VProgressLinear v-if="schoolMigrationState.inUserMigration && isLoading" indeterminate />
								<VCardText>
									<iframe class="full" :src="helpPageUri" :title="t('pages.administration.migration.title')" />
									<VAlert
										v-if="(!schoolMigrationState.inUserMigration || isLoading) && !isNbc"
										density="compact"
										variant="outlined"
										type="info"
										:text="t('pages.administration.migration.tutorialWait')"
									/>
								</VCardText>
								<VCardActions>
									<VRow align="center" justify="space-between">
										<div class="ml-14">
											<VSwitch
												v-show="isNbc && isMigrationNotStarted"
												v-model="matchByPreferredName"
												:label="t('pages.administration.migration.matchByPreferredName')"
												:disabled="isLoading"
												:true-value="true"
												:false-value="false"
												data-testid="migration-preferred-name-switch"
											/>
										</div>
										<div>
											<VBtn
												v-if="isMigrationNotStarted"
												data-testid="start_user_migration"
												variant="flat"
												color="primary"
												:disabled="isLoading"
												@click="setSchoolInUserMigration"
											>
												<VProgressCircular v-if="isLoading" :size="20" indeterminate class="mr-1" />
												{{ t("pages.administration.migration.startUserMigration") }}
											</VBtn>
											<VBtn
												v-else-if="canPerformMigration"
												data-testid="migration_tutorial_next"
												:disabled="isLoading"
												variant="flat"
												color="primary"
												@click="nextStep"
											>
												<VProgressCircular
													v-if="isLoading && schoolMigrationState.inUserMigration"
													:size="20"
													indeterminate
													class="mr-1"
												/>
												{{
													!isLoading || schoolMigrationState.inUserMigration === false
														? t("pages.administration.migration.next")
														: t("pages.administration.migration.waiting")
												}}
											</VBtn>
											<VBtn
												v-else-if="isMigrationFinished"
												id="migration_tutorial_skip"
												variant="flat"
												color="primary"
												@click="nextStep"
											>
												{{ t("pages.administration.migration.next") }}
											</VBtn>
										</div>
									</VRow>
								</VCardActions>
							</VCard>
						</VContainer>
					</VStepperWindowItem>

					<VStepperWindowItem :value="2" data-testid="migration_importUsers">
						<ImportUsers ref="importUsersRef" />
						<div class="d-flex justify-space-between pa-3">
							<div>
								<VBtn data-testid="import-users-cancel-migration-btn" @click="cancelMigration()">
									{{ t("common.actions.cancel") }}
								</VBtn>
								<VBtn class="ml-2" data-testid="import-users-clear-auto-matches-btn" @click="doClearAllAutoMatches()">
									{{ t("pages.administration.migration.clearAutoMatches") }}
								</VBtn>
							</div>

							<div>
								<VBtn @click="migrationStep = 1">
									{{ t("pages.administration.migration.back") }}
								</VBtn>

								<VBtn
									id="migration_importUsers_next"
									class="ml-2"
									color="primary"
									:disabled="!canPerformMigration"
									@click="migrationStep = 3"
								>
									{{ t("pages.administration.migration.next") }}
								</VBtn>
							</div>
						</div>
					</VStepperWindowItem>

					<VStepperWindowItem
						v-if="canPerformMigration && !isMigrationFinished"
						:value="3"
						data-testid="migration_summary"
					>
						<VContainer>
							<VCard :ripple="false" elevation="2" class="pa-5 mb-10" color="grey-lighten-5">
								<div v-if="!isLoading">
									<VCardText>
										<div>
											<p v-for="(paragraph, index) in migrationSummaryParagraphItems" :key="index">
												<span v-if="paragraph.boldText" class="font-weight-bold">
													{{ paragraph.boldText }}
												</span>
												{{
													t(paragraph.text, {
														instance: instanceName,
														source: sourceSystemName,
													})
												}}
											</p>
										</div>
										<VRow>
											<VCheckbox v-model="isMigrationConfirm" :label="t('pages.administration.migration.confirm')" />
										</VRow>
									</VCardText>
									<div class="d-flex justify-space-between">
										<div>
											<VBtn data-testid="summary-cancel-migration-btn" @click="cancelMigration()">
												{{ t("common.actions.cancel") }}
											</VBtn>
										</div>
										<div>
											<VBtn :disabled="isLoading" @click="migrationStep = 2"
												>{{ t("pages.administration.migration.back") }}
											</VBtn>

											<VBtn
												class="ml-2"
												color="primary"
												:disabled="!isMigrationConfirm || isLoading"
												data-testid="migration_performMigration"
												@click="performMigration"
											>
												<VProgressCircular v-if="isLoading" :size="20" indeterminate />
												{{
													isNbc
														? t("pages.administration.migration.nbc.migrate")
														: t("pages.administration.migration.migrate")
												}}
											</VBtn>
										</div>
									</div>
								</div>
								<div v-else>
									<VProgressLinear indeterminate />
									{{ t("pages.administration.migration.performingMigration") }}
								</div>
							</VCard>
						</VContainer>
					</VStepperWindowItem>

					<VStepperWindowItem :value="4" data-testid="migration_finish">
						<div v-if="canFinishMaintenance">
							<VContainer>
								<VCard :ripple="false" elevation="2" class="pa-5 mb-10" color="grey-lighten-5">
									<VCardText>
										<VRow>
											<template v-if="isNbc">
												<p>
													{{
														t("pages.administration.migration.step4.nbc.linkingFinished", {
															source: sourceSystemName,
															instance: instanceName,
															totalMatched: totalMatched,
														})
													}}
												</p>
											</template>
											<template v-else>
												<p>
													{{
														t("pages.administration.migration.step4.linkingFinished", {
															source: sourceSystemName,
															instance: instanceName,
														})
													}}
												</p>
												<p>
													{{ t("pages.administration.migration.step4.transferphase") }}
												</p>
												<ul class="mb-2">
													<li>
														{{
															t("pages.administration.migration.step4.bullets.linkedUsers", {
																source: sourceSystemName,
															})
														}}
													</li>
													<li>
														{{ t("pages.administration.migration.step4.bullets.newUsers", { instance: instanceName }) }}
													</li>
													<li>
														{{
															t("pages.administration.migration.step4.bullets.classes", { source: sourceSystemName })
														}}
													</li>
													<li>
														{{ t("pages.administration.migration.step4.bullets.oldUsers") }}
													</li>
												</ul>
												<p class="font-weight-bold">
													{{ t("pages.administration.migration.step4.endTransferphase") }}
												</p>
											</template>
										</VRow>
									</VCardText>

									<div class="text-right">
										<VBtn class="bg-primary" data-testid="migration_endMaintenance" @click="endMaintenance">
											{{
												isNbc
													? t("pages.administration.migration.finishWizard")
													: t("pages.administration.migration.finishTransferPhase")
											}}
										</VBtn>
									</div>
								</VCard>
							</VContainer>
						</div>
					</VStepperWindowItem>

					<VStepperWindowItem :value="5" data-testid="migration_waitForSync">
						<VContainer>
							<VCard :ripple="false" elevation="2" class="pa-5 mb-10" color="grey-lighten-5">
								<VCardText>
									<template v-if="isNbc">
										<p>
											{{
												t("pages.administration.migration.step5.nbc.linkingFinished", {
													source: sourceSystemName,
													instance: instanceName,
												})
											}}
										</p>
										<ul class="mb-4">
											<li>
												{{
													t("pages.administration.migration.step5.nbc.bullet1", {
														source: sourceSystemName,
													})
												}}
											</li>
											<li>
												{{ t("pages.administration.migration.step4.bullets.oldUsers") }}
											</li>
										</ul>
									</template>
									<template v-else>
										<p>
											{{ t("pages.administration.migration.step5.syncReady1") }}
										</p>
										<p>
											{{
												t("pages.administration.migration.step5.syncReady2", {
													source: sourceSystemName,
													instance: instanceName,
												})
											}}
										</p>

										<p>
											{{
												t("pages.administration.migration.step5.afterSync", {
													source: sourceSystemName,
													instance: instanceName,
												})
											}}
										</p>
										<ul>
											<li>
												{{ t("pages.administration.migration.step5.afterSync.bullet1", { source: sourceSystemName }) }}
											</li>
											<li>
												{{ t("pages.administration.migration.step5.afterSync.bullet2") }}
											</li>
											<li>
												{{ t("pages.administration.migration.step4.bullets.oldUsers") }}
											</li>
										</ul>
									</template>
								</VCardText>
								<div class="text-right">
									<VBtn
										class="bg-primary"
										data-testid="migration_backToAdministration"
										to="/administration/school-settings"
									>
										{{ t("pages.administration.migration.backToAdministration") }}
									</VBtn>
								</div>
							</VCard>
						</VContainer>
					</VStepperWindowItem>
				</VStepperWindow>
			</VStepper>
		</div>
	</DefaultWireframe>
</template>
<script setup lang="ts">
import ImportUsers from "@/components/administration/ImportUsers.vue";
import { BusinessError } from "@/types/common/commons";
import { askConfirmation } from "@/utils/confirmation-dialog.utils";
import { buildPageTitle } from "@/utils/pageTitle";
import { SchoolFeature, SchulcloudTheme } from "@api-server";
import { useSchoolStore, useSchoolStoreRefs } from "@data-app";
import { useEnvConfig, useEnvStore } from "@data-env";
import { useImportUsersStore } from "@data-import-users";
import { mdiClose } from "@icons/material";
import { DefaultWireframe } from "@ui-layout";
import { useTitle } from "@vueuse/core";
import { storeToRefs } from "pinia";
import { computed, ComputedRef, onMounted, onUnmounted, Ref, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const { t } = useI18n();
const importUsersStore = useImportUsersStore();

const router = useRouter();
const { instanceName } = storeToRefs(useEnvStore());
const { fetchSchoolDetails, hasFeature } = useSchoolStore();
const { schoolDetails } = useSchoolStoreRefs();
const schoolMigrationState = ref({
	inUserMigration: schoolDetails.value.inUserMigration,
	inMaintenance: schoolDetails.value.inMaintenance,
});

const migrationStep = ref(1);

const isMigrationConfirm = ref(false);

const errorTimeout = ref(7500);

const isLoading = ref(false);

const matchByPreferredName = ref(false);

const checkTotal: Ref<ReturnType<typeof setTimeout> | undefined> = ref(undefined);

const importUsersRef: Ref<InstanceType<typeof ImportUsers> | null> = ref(null);

const isMigrationNotStarted = computed(() => schoolMigrationState.value.inUserMigration === undefined);

const canPerformMigration = computed(
	() => schoolMigrationState.value.inUserMigration && schoolMigrationState.value.inMaintenance
);

const isMigrationFinished = computed(() => schoolMigrationState.value.inUserMigration === false);

const canFinishMaintenance = computed(() => isMigrationConfirm.value || isMigrationFinished.value);

const isMaintenanceFinished = computed(() => !schoolMigrationState.value.inMaintenance);

const businessError: ComputedRef<BusinessError | null> = computed(() => importUsersStore.businessError);

const totalMatched = computed(() => importUsersStore.importUsersData.totalMatched);

const totalUnmatched = computed(() => importUsersStore.importUsersData.totalUnmatched);

const totalImportUsers = computed(() => importUsersStore.importUsersData.total);

const isBrb = computed(() => useEnvConfig().value.SC_THEME.toLowerCase() === SchulcloudTheme.BRB);

const isNbc = computed(() => useEnvConfig().value.SC_THEME.toLowerCase() === SchulcloudTheme.N21);

const sourceSystemName = computed(() => {
	if (isBrb.value) {
		return t("pages.administration.migration.brbSchulportal");
	} else if (isNbc.value) {
		return "moin.schule";
	} else {
		return t("pages.administration.migration.ldapSource");
	}
});

const helpPageUri = computed(() => {
	if (isBrb.value) return "/help/migration-brb.html";
	if (isNbc.value) return "/help/migration-nbc.html";
	return useEnvConfig().value.MIGRATION_WIZARD_DOCUMENTATION_LINK;
});

useTitle(
	buildPageTitle(
		t("pages.administration.migration.title", {
			source: sourceSystemName.value,
			instance: instanceName.value,
		})
	)
);

const isAllowed = async () => {
	if (useEnvConfig().value.FEATURE_USER_MIGRATION_ENABLED) {
		return true;
	}
	return hasFeature(SchoolFeature.LDAP_UNIVENTION_MIGRATION_SCHOOL);
};

const summary = async () => {
	if (!canPerformMigration.value) {
		return;
	}
	await fetchSchoolDetails();
	schoolMigrationState.value = {
		inUserMigration: schoolDetails.value.inUserMigration,
		inMaintenance: schoolDetails.value.inMaintenance,
	};

	isLoading.value = true;

	await importUsersStore.fetchTotal();
	await importUsersStore.fetchTotalMatched();
	await importUsersStore.fetchTotalUnmatched();

	isLoading.value = false;
};

const startPollingImportUserCount = () => {
	if (schoolMigrationState.value.inUserMigration && totalImportUsers.value === 0) {
		checkTotal.value = setInterval(() => {
			importUsersStore.fetchTotal();
		}, 5000);
	}
	if (totalImportUsers.value > 0) {
		clearInterval(checkTotal.value);
	}
};

const setSchoolInUserMigration = async () => {
	if (schoolMigrationState.value.inUserMigration) {
		return;
	}

	isLoading.value = true;

	if (isNbc.value) {
		await importUsersStore.populateImportUsersFromExternalSystem(matchByPreferredName.value);

		if (importUsersStore.businessError) {
			isLoading.value = false;

			return;
		}
	}

	if (!schoolMigrationState.value.inUserMigration) {
		await importUsersStore.setSchoolInUserMigration();
		schoolMigrationState.value = { inUserMigration: true, inMaintenance: true };
	}
	startPollingImportUserCount();
	isLoading.value = false;
};

const performMigration = async () => {
	isLoading.value = true;

	await importUsersStore.performMigration();

	if (!importUsersStore.businessError) {
		schoolMigrationState.value.inUserMigration = false;
		isLoading.value = false;
		migrationStep.value = 4;
	}
};
const endMaintenance = async () => {
	isLoading.value = true;
	if (schoolMigrationState.value.inMaintenance) {
		await importUsersStore.endSchoolInMaintenance();
	}
	if (!importUsersStore.businessError) {
		schoolMigrationState.value.inMaintenance = isNbc.value;
		migrationStep.value = 5;
	}
	isLoading.value = false;
};

const resetBusinessError = () => {
	importUsersStore.businessError = null;
};

const scrollToTop = () => {
	window.scrollTo(0, 0);
};

const nextStep = () => {
	let nextStep = 0;

	if (migrationStep.value === 1) {
		nextStep = 2;
		if (isMigrationFinished.value) {
			nextStep = 4;
		}
		if (isMaintenanceFinished.value) {
			nextStep = 5;
		}
	}

	migrationStep.value = nextStep;
};

const cancelMigration = async () => {
	const isCancelConfirmed = await askConfirmation({
		title: "components.administration.adminMigrationSection.migrationWizardCancelDialog.Title",
		message: "components.administration.adminMigrationSection.migrationWizardCancelDialog.Description",
		messageType: "warning",
		confirmBtnKey: "common.actions.confirm",
	});
	if (isCancelConfirmed) {
		isLoading.value = true;
		await importUsersStore.cancelMigration();
		migrationStep.value = 0;
		await fetchSchoolDetails();
		isLoading.value = false;
		await redirectToAdminPage();
	}
};

const redirectToAdminPage = async () => {
	await router.push({
		path: "/administration/school-settings",
		query: { openPanels: "migration" },
	});
};

const doClearAllAutoMatches = async () => {
	const isClearConfirmed = await askConfirmation({
		title: "components.administration.adminMigrationSection.clearAutoMatchesDialog.title",
		message: "components.administration.adminMigrationSection.clearAutoMatchesDialog.description",
		messageType: "warning",
		confirmBtnKey: "common.actions.confirm",
	});

	if (isClearConfirmed) {
		isLoading.value = true;

		await importUsersStore.clearAllAutoMatches();

		importUsersRef.value?.reloadData();

		isLoading.value = false;
	}
};

const migrationSummaryParagraphItems = computed(() => [
	{
		text: "pages.administration.migration.summary.firstParagraph",
	},
	{
		boldText: totalMatched.value,
		text: "pages.administration.migration.summary.secondParagraph.importUsersCount",
	},
	{
		boldText: totalImportUsers.value - totalMatched.value,
		text: "pages.administration.migration.summary.thirdParagraph.importUsersUnmatchedCount",
	},
	{
		boldText: isNbc.value ? undefined : totalUnmatched.value,
		text: isNbc.value
			? "pages.administration.migration.summary.lastParagraph.nbc"
			: "pages.administration.migration.summary.lastParagraph.usersUnmatchedCount",
	},
]);

watch(migrationStep, async (val) => {
	if (val === 1 || val === 3) {
		await summary();
	}

	scrollToTop();
});

watch(totalImportUsers, (val) => {
	if (val > 0) {
		clearInterval(checkTotal.value);
	}
});

onMounted(async () => {
	const allowed = await isAllowed();
	if (!allowed) {
		await router.push("/");
		return;
	}
	await summary();
	startPollingImportUserCount();
});

onUnmounted(() => {
	if (checkTotal.value) {
		clearInterval(checkTotal.value);
	}
});
</script>

<style scoped>
.v-stepper__content {
	padding: 0;
}

.v-card__text {
	font-size: var(--text-md);
}

iframe.full {
	width: 100%;
	min-height: 800px;
	overflow: scroll;
	border: none;
}
</style>

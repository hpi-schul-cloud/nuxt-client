<template>
	<SvsDialog
		:model-value="job !== undefined"
		:title="title"
		data-testid="board-import-report-dialog"
		:max-width="880"
		:fullscreen="xs"
		:scrollable="xs"
		is-open-state-managed-externally
		@cancel="boardImportJobsStore.closeReport()"
		@update:model-value="(open: boolean) => !open && boardImportJobsStore.closeReport()"
	>
		<template #content>
			<div v-if="shownJob && report" class="d-flex flex-column ga-4">
				<p class="text-body-2 opacity-80 ma-0" data-testid="board-import-report-meta">
					{{ t("feature-board-import.report.meta", { source: sourceLabel, date: importDate, time: importTime }) }}
					{{ t("feature-board-import.report.availableUntil", { date: availableUntil }) }}
					{{ t("feature-board-import.report.onlyYou") }}
				</p>

				<component :is="summary.alert" data-testid="board-import-report-summary" :data-summary="summary.name">
					<strong>{{ t(`feature-board-import.report.summary.${summary.name}.title`) }}</strong>
					{{ t(`feature-board-import.report.summary.${summary.name}.text`) }}
				</component>

				<div class="report-counts" :class="{ 'report-counts-compact': xs }">
					<div
						v-for="count in counts"
						:key="count.name"
						class="bg-surface-light rounded"
						:class="xs ? 'd-flex align-center ga-3 px-4 py-2' : 'pa-4'"
						:data-testid="`board-import-report-count-${count.name}`"
					>
						<div class="report-count-value font-weight-bold" :class="xs ? 'text-h2' : 'text-h1'">
							{{ count.value }}
						</div>
						<div class="d-flex align-center ga-1" :class="{ 'mt-1': !xs }">
							<VIcon size="20" :icon="count.icon" />
							{{ t(`feature-board-import.report.result.${count.name}`) }}
						</div>
					</div>
				</div>

				<div
					v-if="checkItems.length"
					class="report-check rounded px-4 py-3"
					:class="{ 'report-check-missing': report.hasMissingContent }"
					data-testid="board-import-report-check"
				>
					<div class="font-weight-bold">{{ t("feature-board-import.report.check.title") }}</div>
					<ul class="pl-6">
						<li v-for="(item, index) in checkItems" :key="index" data-testid="board-import-report-check-item">
							{{ item }}
						</li>
					</ul>
				</div>

				<div v-if="generalMessages.length" data-testid="board-import-report-general">
					<h3 class="text-h5 mt-0 mb-1">{{ t("feature-board-import.report.general.title") }}</h3>
					<ul class="pl-6">
						<li v-for="(message, index) in generalMessages" :key="index" data-testid="board-import-report-general-note">
							{{ message }}
						</li>
					</ul>
				</div>

				<div v-if="report.rows.length">
					<h3 :id="tableTitleId" class="text-h5 mt-0 mb-1">{{ t("feature-board-import.report.table.title") }}</h3>
					<VChipGroup
						v-model="filter"
						mandatory
						column
						selected-class="report-filter-selected"
						role="group"
						:aria-label="t('feature-board-import.report.filter.label')"
						data-testid="board-import-report-filter"
					>
						<VChip
							v-for="option in filterOptions"
							:key="option.value"
							:value="option.value"
							class="report-filter font-weight-bold"
							variant="flat"
							role="button"
							:aria-pressed="filter === option.value"
							:data-testid="`board-import-report-filter-${option.value}`"
						>
							{{ t(`feature-board-import.report.filter.${option.value}`, { count: option.count }) }}
						</VChip>
					</VChipGroup>
					<ul
						v-if="xs"
						class="report-list d-flex flex-column ga-2 mt-2 pa-0"
						role="list"
						:aria-labelledby="tableTitleId"
						data-testid="board-import-report-list"
					>
						<li
							v-for="(row, index) in filteredRows"
							:key="index"
							class="border rounded pa-3"
							data-testid="board-import-report-row"
							:data-result="row.result"
						>
							<div class="d-flex align-start justify-space-between ga-2">
								<div class="text-break">
									<div class="font-weight-bold" data-testid="board-import-report-row-card">
										{{ row.cardTitle || withoutTitle }}
									</div>
									<div class="text-body-2 opacity-80" data-testid="board-import-report-row-section">
										{{ t("feature-board-import.report.table.section") }}: {{ row.sectionTitle || withoutTitle }}
									</div>
								</div>
								<VChip
									class="flex-shrink-0"
									size="small"
									variant="tonal"
									:color="resultColors[row.result]"
									:prepend-icon="resultIcons[row.result]"
								>
									<span class="report-chip-text">{{ t(`feature-board-import.report.result.${row.result}`) }}</span>
								</VChip>
							</div>
							<div
								v-for="(message, noteIndex) in row.messages"
								:key="noteIndex"
								class="mt-2"
								data-testid="board-import-report-row-note"
							>
								{{ message }}
							</div>
						</li>
					</ul>
					<VTable v-else class="report-table mt-2" data-testid="board-import-report-table">
						<template #wrapper>
							<!-- VTable puts its attributes on its outer div, so the table element gets the name here. -->
							<div class="v-table__wrapper">
								<table :aria-labelledby="tableTitleId">
									<thead>
										<tr>
											<th scope="col">{{ t("feature-board-import.report.table.section") }}</th>
											<th scope="col">{{ t("feature-board-import.report.table.card") }}</th>
											<th scope="col">{{ t("feature-board-import.report.table.result") }}</th>
											<th scope="col">{{ t("feature-board-import.report.table.note") }}</th>
										</tr>
									</thead>
									<tbody>
										<tr
											v-for="(row, index) in filteredRows"
											:key="index"
											class="report-row"
											data-testid="board-import-report-row"
											:data-result="row.result"
										>
											<td class="text-break">{{ row.sectionTitle || withoutTitle }}</td>
											<td class="text-break">{{ row.cardTitle || withoutTitle }}</td>
											<td>
												<VChip
													size="small"
													variant="tonal"
													:color="resultColors[row.result]"
													:prepend-icon="resultIcons[row.result]"
												>
													<span class="report-chip-text">{{
														t(`feature-board-import.report.result.${row.result}`)
													}}</span>
												</VChip>
											</td>
											<td>
												<div v-for="(message, noteIndex) in row.messages" :key="noteIndex">{{ message }}</div>
											</td>
										</tr>
									</tbody>
								</table>
							</div>
						</template>
					</VTable>
				</div>
				<p v-else-if="report.counts.complete" class="ma-0" data-testid="board-import-report-no-rows">
					{{ t("feature-board-import.report.noRows", { count: report.counts.complete }) }}
				</p>
			</div>
		</template>
		<template #actions>
			<SvsDialogBtnCancel
				text-lang-key="common.labels.close"
				data-testid="board-import-report-close"
				@click="boardImportJobsStore.closeReport()"
			/>
			<VBtn
				v-if="shownJob?.sourceLink"
				variant="text"
				:href="shownJob.sourceLink"
				target="_blank"
				rel="noopener noreferrer"
				:prepend-icon="mdiOpenInNew"
				data-testid="board-import-report-open-original"
			>
				{{ t("feature-board-import.report.openOriginal", { source: sourceLabel }) }}
			</VBtn>
			<SvsDialogBtnConfirm
				v-if="shownJob?.boardId"
				text-lang-key="feature-board-import.report.openBoard"
				data-testid="board-import-report-open-board"
				@click="onOpenBoard"
			/>
		</template>
	</SvsDialog>
</template>

<script setup lang="ts">
import { useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportReportResult, getBoardImportNoteResult, getBoardImportReport } from "./board-import-report";
import { formatUtc } from "@/utils/date-time.utils";
import { useUid } from "@/utils/uid";
import { BoardImportJobResponse, BoardImportNoteType } from "@api-board-import";
import { useBoardImportJobsStore } from "@data-board-import";
import { mdiCheck, mdiMinus, mdiOpenInNew, mdiPencilOutline } from "@icons/material";
import { InfoAlert, SuccessAlert, WarningAlert } from "@ui-alert";
import { SvsDialog, SvsDialogBtnCancel, SvsDialogBtnConfirm } from "@ui-dialog";
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { useDisplay } from "vuetify";

const MAX_CHECK_ITEMS = 3;

type Filter = "all" | BoardImportReportResult;

const { t } = useI18n();
const router = useRouter();
const { uid } = useUid();
const { xs } = useDisplay();
const { getJobTitle, getNoteMessage, getSourceLabel } = useBoardImportMessages();
const boardImportJobsStore = useBoardImportJobsStore();
const { reportJob: job } = storeToRefs(boardImportJobsStore);

const tableTitleId = `board-import-report-${uid.value}-table-title`;
const filter = ref<Filter>("all");

// The dialog keeps the content of the last job while it closes.
const shownJob = ref<BoardImportJobResponse>();
watch(
	job,
	(newJob) => {
		if (newJob) {
			shownJob.value = newJob;
			filter.value = "all";
		}
	},
	{ immediate: true }
);

const report = computed(() => (shownJob.value ? getBoardImportReport(shownJob.value) : undefined));
const withoutTitle = computed(() => t("feature-board-import.dialog.notes.withoutTitle"));

const title = computed(() =>
	shownJob.value ? t("feature-board-import.report.title", { title: getJobTitle(shownJob.value) }) : ""
);
const sourceLabel = computed(() => getSourceLabel(shownJob.value?.sourceType ?? ""));
const importedAt = computed(() => shownJob.value?.endedAt ?? shownJob.value?.createdAt);
const importDate = computed(() => formatUtc(importedAt.value, "date"));
const importTime = computed(() => formatUtc(importedAt.value, "time"));
const availableUntil = computed(() => formatUtc(shownJob.value?.expiresAt, "date"));

const summary = computed(() => {
	if (!shownJob.value?.notes.length) return { name: "complete", alert: SuccessAlert };
	if (report.value?.hasMissingContent) return { name: "missing", alert: WarningAlert };

	return { name: "adjusted", alert: InfoAlert };
});

const resultIcons: Record<BoardImportReportResult, string> = {
	[BoardImportReportResult.ADJUSTED]: mdiPencilOutline,
	[BoardImportReportResult.MISSING]: mdiMinus,
};

const resultColors: Record<BoardImportReportResult, string> = {
	[BoardImportReportResult.ADJUSTED]: "info",
	[BoardImportReportResult.MISSING]: "warning",
};

const counts = computed(() => {
	const { complete = 0, adjusted = 0, missing = 0 } = report.value?.counts ?? {};

	return [
		{ name: "complete", value: complete, icon: mdiCheck },
		{ name: BoardImportReportResult.ADJUSTED, value: adjusted, icon: resultIcons.adjusted },
		{ name: BoardImportReportResult.MISSING, value: missing, icon: resultIcons.missing },
	];
});

const rows = computed(() =>
	(report.value?.rows ?? []).map((row) => ({ ...row, messages: row.notes.map(getNoteMessage) }))
);
const filteredRows = computed(() => rows.value.filter((row) => filter.value === "all" || row.result === filter.value));

const filterOptions = computed(() => {
	const { adjusted = 0, missing = 0 } = report.value?.counts ?? {};
	const options: { value: Filter; count: number }[] = [
		{ value: "all", count: rows.value.length },
		{ value: BoardImportReportResult.ADJUSTED, count: adjusted },
		{ value: BoardImportReportResult.MISSING, count: missing },
	];

	return options.filter((option) => option.value === "all" || option.count > 0);
});

const checkItems = computed(() => {
	const cardNotes = (report.value?.rows ?? []).flatMap((row) =>
		row.notes.map((note) => ({ card: row.cardTitle || withoutTitle.value, note }))
	);
	const isMissing = (item: (typeof cardNotes)[number]): boolean =>
		getBoardImportNoteResult(item.note) === BoardImportReportResult.MISSING;
	const sortedNotes = [...cardNotes.filter(isMissing), ...cardNotes.filter((item) => !isMissing(item))];

	const hiddenContentItems = (report.value?.generalNotes ?? [])
		.filter((note) => note.type === BoardImportNoteType.HIDDEN_CONTENT_VISIBLE)
		.map(getNoteMessage);
	const cardItems = sortedNotes.map(({ card, note }) =>
		t("feature-board-import.report.check.item", { card, message: getNoteMessage(note) })
	);

	return [...hiddenContentItems, ...cardItems].slice(0, MAX_CHECK_ITEMS);
});

const generalMessages = computed(() => (report.value?.generalNotes ?? []).map(getNoteMessage));

const onOpenBoard = (): void => {
	const boardId = shownJob.value?.boardId;
	boardImportJobsStore.closeReport();
	if (boardId) {
		void router.push(`/boards/${boardId}`);
	}
};
</script>

<style scoped>
.report-counts {
	display: grid;
	grid-template-columns: repeat(3, 1fr);
	gap: 16px;
}

.report-count-value {
	line-height: 1.1;
}

.report-counts-compact {
	grid-template-columns: 1fr;
	gap: 8px;
}

.report-counts-compact .report-count-value {
	min-width: 3ch;
}

.report-list {
	list-style: none;
}

.report-check {
	background-color: rgba(var(--v-theme-info), 0.08);
}

.report-check-missing {
	background-color: rgba(var(--v-theme-warning), 0.1);
}

.report-filter {
	background-color: rgb(var(--v-theme-surface-light));
	box-shadow: inset 0 0 0 1px rgba(var(--v-theme-on-surface), 0.2);
	color: rgb(var(--v-theme-on-surface));
}

.report-filter-selected {
	background-color: rgb(var(--v-theme-primary-lighten));
	box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary));
	color: rgb(var(--v-theme-primary-darken-1));
}

.report-table th {
	background-color: rgb(var(--v-theme-surface-light));
	font-weight: 700 !important;
	white-space: nowrap;
}

.report-row td {
	padding-top: 10px !important;
	padding-bottom: 10px !important;
	vertical-align: top;
}

/* The tonal chip takes its text color from the status color, which has too little contrast for text. */
.report-chip-text {
	color: rgba(var(--v-theme-on-surface));
}
</style>

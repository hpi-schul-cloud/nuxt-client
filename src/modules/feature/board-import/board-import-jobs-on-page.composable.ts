import { useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportJobResponse, BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { AlertPayload, useNotificationStore } from "@data-app";
import { hasBoardImportJobMissingCardContent, useBoardImportJobsStore } from "@data-board-import";
import { storeToRefs } from "pinia";
import { MaybeRefOrGetter, onScopeDispose, toValue, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const NOTIFICATION_DURATION_MS = 10000;

const hasDeviations = (job: BoardImportJobResponse): boolean => job.notes.length > 0;

interface OpenNotification {
	jobs: BoardImportJobResponse[];
	isForThisPageOnly: boolean;
	remove: () => void;
}

export const useBoardImportJobsOnPage = (options: {
	targetType: BoardImportTargetType;
	// Without an id, the page has no jobs.
	targetId: MaybeRefOrGetter<string | undefined>;
	// Called one time for all jobs that ended together.
	onJobEnded: () => void;
}) => {
	const { t } = useI18n();
	const router = useRouter();
	const { getJobTitle } = useBoardImportMessages();
	const boardImportJobsStore = useBoardImportJobsStore();
	const { tileJobs, tileBoardIds } = storeToRefs(boardImportJobsStore);

	const getNotificationAction = (job: BoardImportJobResponse): { text: string; handler: () => void } | undefined => {
		const { boardId } = job;
		if (job.status === BoardImportJobStatus.FAILED) {
			return {
				text: t("feature-board-import.job.details"),
				handler: () => boardImportJobsStore.showFailureDetails(job),
			};
		}
		if (hasDeviations(job)) {
			return {
				text: t("feature-board-import.report.show"),
				handler: () => boardImportJobsStore.showReport(job),
			};
		}
		if (boardId) {
			return { text: t("pages.room.boardCard.label.openItem"), handler: () => void router.push(`/boards/${boardId}`) };
		}

		return undefined;
	};

	// At most one notification of the import is open: a job that ends while one is open replaces it with a summary.
	let openNotification: OpenNotification | undefined;

	const removeOpenNotification = (): void => {
		const notification = openNotification;
		openNotification = undefined;
		notification?.remove();
	};

	// A notification that outlives the target stays open, but the jobs of the next target must not join it.
	const releaseNotification = (): void => {
		if (openNotification?.isForThisPageOnly) {
			removeOpenNotification();
		} else {
			openNotification = undefined;
		}
	};

	const showNotification = (
		payload: AlertPayload,
		jobs: BoardImportJobResponse[],
		isForThisPageOnly: boolean
	): void => {
		const onRemoved = (): void => {
			if (openNotification === notification) {
				openNotification = undefined;
			}
		};
		const remove = useNotificationStore().notify({ ...payload, onRemoved });
		const notification: OpenNotification = { jobs, isForThisPageOnly, remove };
		openNotification = notification;
	};

	const showJobNotification = (job: BoardImportJobResponse): void => {
		const isFinished = job.status === BoardImportJobStatus.FINISHED;
		let textKey = "feature-board-import.notification.failed";
		if (isFinished) {
			textKey = hasBoardImportJobMissingCardContent(job)
				? "feature-board-import.notification.finishedWithMissingContent"
				: "feature-board-import.notification.finished";
		}
		const action = getNotificationAction(job);
		// The action of such a notification opens a dialog of this page.
		const hasDialogAction = !isFinished || hasDeviations(job);

		showNotification(
			{
				text: t(textKey, { title: getJobTitle(job) }),
				status: isFinished ? "success" : "error",
				autoClose: action === undefined,
				duration: NOTIFICATION_DURATION_MS,
				action,
			},
			[job],
			hasDialogAction
		);
	};

	const showSummaryNotification = (jobs: BoardImportJobResponse[]): void => {
		const finishedJobs = jobs.filter((job) => job.status === BoardImportJobStatus.FINISHED);
		const failedCount = jobs.length - finishedJobs.length;
		const missingContentCount = finishedJobs.filter(hasBoardImportJobMissingCardContent).length;

		const counts: string[] = [];
		if (finishedJobs.length > 0) {
			counts.push(t("feature-board-import.notification.summary.finished", finishedJobs.length));
		}
		if (failedCount > 0) {
			counts.push(t("feature-board-import.notification.summary.failed", failedCount));
		}
		const sentences = [`${counts.join(", ")}.`];
		if (missingContentCount > 0) {
			sentences.push(t("feature-board-import.notification.summary.missingContent", missingContentCount));
		}

		showNotification(
			{ text: sentences.join(" "), status: failedCount > 0 ? "error" : "success", autoClose: false },
			jobs,
			true
		);
	};

	const notifyJobEnded = (job: BoardImportJobResponse): void => {
		const openJobs = openNotification?.jobs;
		removeOpenNotification();

		if (openJobs) {
			showSummaryNotification([...openJobs, job]);
		} else {
			showJobNotification(job);
		}
	};

	boardImportJobsStore.onJobsEnded((jobs) => {
		jobs.forEach(notifyJobEnded);
		options.onJobEnded();
	});

	watch(
		() => toValue(options.targetId),
		(targetId) => {
			releaseNotification();
			if (targetId) {
				boardImportJobsStore.watchTarget(options.targetType, targetId);
			} else {
				boardImportJobsStore.unwatchTarget();
			}
		},
		{ immediate: true }
	);

	onScopeDispose(() => {
		releaseNotification();
		boardImportJobsStore.unwatchTarget();
	});

	return { tileJobs, tileBoardIds };
};

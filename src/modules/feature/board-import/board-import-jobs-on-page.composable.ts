import { useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportJobResponse, BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { useNotificationStore } from "@data-app";
import { hasBoardImportJobMissingCardContent, useBoardImportJobsStore } from "@data-board-import";
import { storeToRefs } from "pinia";
import { MaybeRefOrGetter, onScopeDispose, toValue, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const NOTIFICATION_DURATION_MS = 10000;

const hasDeviations = (job: BoardImportJobResponse): boolean => job.notes.length > 0;

export const useBoardImportJobsOnPage = (options: {
	targetType: BoardImportTargetType;
	// Without an id, the page has no jobs.
	targetId: MaybeRefOrGetter<string | undefined>;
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

	// The action of these notifications opens a dialog of this page, so they must not outlive the page.
	let removeDialogNotifications: (() => void)[] = [];

	const clearDialogNotifications = (): void => {
		removeDialogNotifications.forEach((remove) => remove());
		removeDialogNotifications = [];
	};

	const notifyJobEnded = (job: BoardImportJobResponse): void => {
		const isFinished = job.status === BoardImportJobStatus.FINISHED;
		let textKey = "feature-board-import.notification.failed";
		if (isFinished) {
			textKey = hasBoardImportJobMissingCardContent(job)
				? "feature-board-import.notification.finishedWithMissingContent"
				: "feature-board-import.notification.finished";
		}

		const remove = useNotificationStore().notify({
			text: t(textKey, { title: getJobTitle(job) }),
			status: isFinished ? "success" : "error",
			duration: NOTIFICATION_DURATION_MS,
			action: getNotificationAction(job),
		});
		if (!isFinished || hasDeviations(job)) {
			removeDialogNotifications.push(remove);
		}
	};

	boardImportJobsStore.onJobEnded((job) => {
		notifyJobEnded(job);
		options.onJobEnded();
	});

	watch(
		() => toValue(options.targetId),
		(targetId) => {
			clearDialogNotifications();
			if (targetId) {
				boardImportJobsStore.watchTarget(options.targetType, targetId);
			} else {
				boardImportJobsStore.unwatchTarget();
			}
		},
		{ immediate: true }
	);

	onScopeDispose(() => {
		clearDialogNotifications();
		boardImportJobsStore.unwatchTarget();
	});

	return { tileJobs, tileBoardIds };
};

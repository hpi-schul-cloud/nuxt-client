import { useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportJobResponse, BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { useNotificationStore } from "@data-app";
import { useBoardImportJobsStore } from "@data-board-import";
import { storeToRefs } from "pinia";
import { MaybeRefOrGetter, onScopeDispose, toValue, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const NOTIFICATION_DURATION_MS = 10000;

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
		if (boardId) {
			return { text: t("pages.room.boardCard.label.openItem"), handler: () => void router.push(`/boards/${boardId}`) };
		}

		return undefined;
	};

	// The details of a failed job open in the dialog of this page, so its notification must not outlive the page.
	let removeFailedNotifications: (() => void)[] = [];

	const clearFailedNotifications = (): void => {
		removeFailedNotifications.forEach((remove) => remove());
		removeFailedNotifications = [];
	};

	const notifyJobEnded = (job: BoardImportJobResponse): void => {
		const isFinished = job.status === BoardImportJobStatus.FINISHED;

		const remove = useNotificationStore().notify({
			text: t(`feature-board-import.notification.${isFinished ? "finished" : "failed"}`, { title: getJobTitle(job) }),
			status: isFinished ? "success" : "error",
			duration: NOTIFICATION_DURATION_MS,
			action: getNotificationAction(job),
		});
		if (!isFinished) {
			removeFailedNotifications.push(remove);
		}
	};

	boardImportJobsStore.onJobEnded((job) => {
		notifyJobEnded(job);
		options.onJobEnded();
	});

	watch(
		() => toValue(options.targetId),
		(targetId) => {
			clearFailedNotifications();
			if (targetId) {
				boardImportJobsStore.watchTarget(options.targetType, targetId);
			} else {
				boardImportJobsStore.unwatchTarget();
			}
		},
		{ immediate: true }
	);

	onScopeDispose(() => {
		clearFailedNotifications();
		boardImportJobsStore.unwatchTarget();
	});

	return { tileJobs, tileBoardIds };
};

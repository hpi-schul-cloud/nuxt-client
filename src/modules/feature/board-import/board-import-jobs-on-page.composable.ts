import { useBoardImportMessages } from "./board-import-messages.composable";
import { BoardImportJobResponse, BoardImportJobStatus, BoardImportTargetType } from "@api-board-import";
import { useNotificationStore } from "@data-app";
import { useBoardImportJobsStore } from "@data-board-import";
import { storeToRefs } from "pinia";
import { MaybeRefOrGetter, onScopeDispose, toValue, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

const NOTIFICATION_DURATION_MS = 10000;

// Shows the import jobs of the user on the page of a room or course, and tells the user when a job ends.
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
	const { openJobs, openBoardIds } = storeToRefs(boardImportJobsStore);

	const notifyJobEnded = (job: BoardImportJobResponse): void => {
		const title = getJobTitle(job);
		const { boardId } = job;

		if (job.status === BoardImportJobStatus.FINISHED) {
			useNotificationStore().notify({
				text: t("feature-board-import.notification.finished", { title }),
				status: "success",
				duration: NOTIFICATION_DURATION_MS,
				action: boardId
					? { text: t("pages.room.boardCard.label.openItem"), handler: () => void router.push(`/boards/${boardId}`) }
					: undefined,
			});
		} else {
			useNotificationStore().notify({
				text: t("feature-board-import.notification.failed", { title }),
				status: "error",
				duration: NOTIFICATION_DURATION_MS,
			});
		}
	};

	boardImportJobsStore.onJobEnded((job) => {
		notifyJobEnded(job);
		options.onJobEnded();
	});

	watch(
		() => toValue(options.targetId),
		(targetId) => {
			if (targetId) {
				boardImportJobsStore.watchTarget(options.targetType, targetId);
			} else {
				boardImportJobsStore.unwatchTarget();
			}
		},
		{ immediate: true }
	);

	onScopeDispose(() => boardImportJobsStore.unwatchTarget());

	return { openJobs, openBoardIds };
};

import { useBoardImportJobsOnPage } from "./board-import-jobs-on-page.composable";
import { boardImportJobResponseFactory, mockedPiniaStoreTyping, mountComposable } from "@@/tests/test-utils";
import { createTestingI18n } from "@@/tests/test-utils/setup";
import {
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportNoteResponse,
	BoardImportNoteType,
	BoardImportTargetType,
} from "@api-board-import";
import { useNotificationStore } from "@data-app";
import { useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { nextTick, ref } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

describe("useBoardImportJobsOnPage", () => {
	const targetType = BoardImportTargetType.COURSE;

	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	const setup = (initialTargetId: string | undefined = "course-id") => {
		const router = createRouterMock();
		injectRouterMock(router);
		const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
		const notificationStore = mockedPiniaStoreTyping(useNotificationStore);
		const targetId = ref(initialTargetId);
		const onJobEnded = vi.fn();

		const { tileJobs, tileBoardIds, wrapper } = mountComposable(
			() => useBoardImportJobsOnPage({ targetType, targetId, onJobEnded }),
			{
				global: {
					plugins: [
						createTestingI18n({
							messages: {
								en: {
									"feature-board-import.notification.finished": "finished {title}",
									"feature-board-import.notification.finishedWithMissingContent":
										"finished with missing content {title}",
									"feature-board-import.notification.failed": "failed {title}",
									"feature-board-import.notification.summary.finished": "1 finished | {n} finished",
									"feature-board-import.notification.summary.failed": "1 failed | {n} failed",
									"feature-board-import.notification.summary.missingContent":
										"1 with missing content. | {n} with missing content.",
								},
							},
						}),
					],
				},
			}
		);
		const endJobs = (jobs: BoardImportJobResponse[]) => boardImportJobsStore.onJobsEnded.mock.calls[0][0](jobs);
		const endJob = (job: BoardImportJobResponse) => endJobs([job]);

		return {
			router,
			boardImportJobsStore,
			notificationStore,
			targetId,
			onJobEnded,
			tileJobs,
			tileBoardIds,
			wrapper,
			endJob,
			endJobs,
		};
	};

	describe("when the page has a target", () => {
		it("should watch the jobs of the target", () => {
			const { boardImportJobsStore, targetId } = setup();

			expect(boardImportJobsStore.watchTarget).toHaveBeenCalledWith(targetType, targetId.value);
		});

		it("should watch the jobs of the new target when the target changes", async () => {
			const { boardImportJobsStore, targetId } = setup();

			targetId.value = "other-course-id";
			await Promise.resolve();

			expect(boardImportJobsStore.watchTarget).toHaveBeenLastCalledWith(targetType, "other-course-id");
		});

		it("should give the jobs that have a tile and their boards", () => {
			const { boardImportJobsStore, tileJobs, tileBoardIds } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, boardId: "board-id" });

			boardImportJobsStore.jobs = [job];

			expect(tileJobs.value).toEqual([job]);
			expect(tileBoardIds.value).toEqual(["board-id"]);
		});

		it("should stop to watch the jobs when the page is closed", () => {
			const { boardImportJobsStore, wrapper } = setup();

			wrapper.unmount();

			expect(boardImportJobsStore.unwatchTarget).toHaveBeenCalled();
		});
	});

	describe("when the page has no target", () => {
		it("should not watch jobs", () => {
			const { boardImportJobsStore } = setup("");

			expect(boardImportJobsStore.watchTarget).not.toHaveBeenCalled();
			expect(boardImportJobsStore.unwatchTarget).toHaveBeenCalled();
		});
	});

	describe("when a job finished", () => {
		const setupFinishedJob = (boardId?: string, notes: BoardImportNoteResponse[] = []) => {
			const result = setup();
			const job = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				title: "Board title",
				boardId,
				notes,
			});
			const removeNotification = vi.fn();
			result.notificationStore.notify.mockReturnValueOnce(removeNotification);
			result.endJob(job);
			const notification = result.notificationStore.notify.mock.calls[0][0];

			return { ...result, job, notification, removeNotification };
		};

		it("should tell the user and the page", () => {
			const { notification, onJobEnded } = setupFinishedJob("board-id");

			expect(notification).toMatchObject({ text: "finished Board title", status: "success" });
			expect(onJobEnded).toHaveBeenCalledTimes(1);
		});

		it("should offer to open the board", () => {
			const { notification, router } = setupFinishedJob("board-id");

			notification.action?.handler();

			expect(notification.action?.text).toBe("pages.room.boardCard.label.openItem");
			expect(router.push).toHaveBeenCalledWith("/boards/board-id");
		});

		it("should keep the notification open until the user closes it", () => {
			const { notification } = setupFinishedJob("board-id");

			expect(notification.autoClose).toBe(false);
		});

		it("should offer no action for a job without board", () => {
			const { notification } = setupFinishedJob();

			expect(notification.action).toBeUndefined();
		});

		it("should close the notification of a job without board after some time", () => {
			const { notification } = setupFinishedJob();

			expect(notification.autoClose).toBe(true);
		});

		it("should tell the user that content is missing for a job with a note for missing content of a card", () => {
			const { notification } = setupFinishedJob("board-id", [
				{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
				{ type: BoardImportNoteType.ELEMENT_LEFT_OUT },
			]);

			expect(notification).toMatchObject({ text: "finished with missing content Board title", status: "success" });
		});

		it("should not tell the user that content is missing for a job with other notes only", () => {
			const { notification } = setupFinishedJob("board-id", [
				{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
				{ type: BoardImportNoteType.BOARD_DESCRIPTION_LEFT_OUT },
			]);

			expect(notification).toMatchObject({ text: "finished Board title" });
		});

		it("should offer to show the report for a job with notes", () => {
			const { notification, job, boardImportJobsStore, router } = setupFinishedJob("board-id", [
				{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
			]);

			notification.action?.handler();

			expect(notification.action?.text).toBe("feature-board-import.report.show");
			expect(boardImportJobsStore.showReport).toHaveBeenCalledWith(job);
			expect(router.push).not.toHaveBeenCalled();
		});

		it("should remove the notification of a job with notes when the page is closed", () => {
			const { removeNotification, wrapper } = setupFinishedJob("board-id", [
				{ type: BoardImportNoteType.TEXT_FORMATTING_LOST },
			]);

			wrapper.unmount();

			expect(removeNotification).toHaveBeenCalledTimes(1);
		});
	});

	describe("when a job failed", () => {
		it("should tell the user and the page, with the source in place of a missing title", () => {
			const { endJob, notificationStore, onJobEnded } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, sourceType: "padlet" });

			endJob(job);

			expect(notificationStore.notify).toHaveBeenCalledWith(
				expect.objectContaining({ text: "failed feature-board-import.job.titleFallback", status: "error" })
			);
			expect(onJobEnded).toHaveBeenCalledTimes(1);
		});

		it("should offer to show the details, also for a job with a board", () => {
			const { endJob, notificationStore, boardImportJobsStore, router } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, boardId: "board-id" });

			endJob(job);
			const notification = notificationStore.notify.mock.calls[0][0];
			notification.action?.handler();

			expect(notification.action?.text).toBe("feature-board-import.job.details");
			expect(boardImportJobsStore.showFailureDetails).toHaveBeenCalledWith(job);
			expect(router.push).not.toHaveBeenCalled();
		});

		it("should keep the notification open until the user closes it", () => {
			const { endJob, notificationStore } = setup();

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED }));

			expect(notificationStore.notify.mock.calls[0][0].autoClose).toBe(false);
		});

		it("should remove the notification when the target changes", async () => {
			const { endJob, notificationStore, targetId } = setup();
			const removeNotification = vi.fn();
			notificationStore.notify.mockReturnValueOnce(removeNotification);

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED }));
			targetId.value = "other-course-id";
			await nextTick();

			expect(removeNotification).toHaveBeenCalledTimes(1);
		});

		it("should remove the notification when the page is closed", () => {
			const { endJob, notificationStore, wrapper } = setup();
			const removeNotification = vi.fn();
			notificationStore.notify.mockReturnValueOnce(removeNotification);

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED }));
			wrapper.unmount();

			expect(removeNotification).toHaveBeenCalledTimes(1);
		});
	});

	describe("when a job without notes finished and the page is closed", () => {
		it("should keep the notification", () => {
			const { endJob, notificationStore, wrapper } = setup();
			const removeNotification = vi.fn();
			notificationStore.notify.mockReturnValueOnce(removeNotification);

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED }));
			wrapper.unmount();

			expect(removeNotification).not.toHaveBeenCalled();
		});
	});

	describe("when a job ends while a notification of the import is open", () => {
		const setupEndedJobs = (...jobs: BoardImportJobResponse[]) => {
			const result = setup();
			const removeNotifications = jobs.map(() => {
				const removeNotification = vi.fn();
				result.notificationStore.notify.mockReturnValueOnce(removeNotification);

				return removeNotification;
			});
			jobs.forEach((job) => result.endJob(job));
			const notifications = result.notificationStore.notify.mock.calls.map(([notification]) => notification);
			const lastNotification = notifications[notifications.length - 1];

			return { ...result, removeNotifications, notifications, lastNotification };
		};
		const finishedJob = () =>
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED, boardId: "board-id" });
		const jobWithMissingContent = () =>
			boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: "board-id",
				notes: [{ type: BoardImportNoteType.ELEMENT_LEFT_OUT }],
			});
		const failedJob = () => boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED });

		it("should tell the page once when the jobs end together", () => {
			const { endJobs, notificationStore, onJobEnded } = setup();
			notificationStore.notify.mockReturnValue(vi.fn());

			endJobs([finishedJob(), failedJob()]);

			expect(onJobEnded).toHaveBeenCalledTimes(1);
			expect(notificationStore.notify).toHaveBeenLastCalledWith(
				expect.objectContaining({ text: "1 finished, 1 failed.", status: "error" })
			);
		});

		it("should replace the open notification with one summary", () => {
			const { removeNotifications, notifications, lastNotification } = setupEndedJobs(finishedJob(), finishedJob());

			expect(notifications).toHaveLength(2);
			expect(removeNotifications[0]).toHaveBeenCalledTimes(1);
			expect(lastNotification).toMatchObject({ text: "2 finished.", status: "success" });
		});

		it("should keep the summary open until the user closes it, without an action", () => {
			const { lastNotification } = setupEndedJobs(finishedJob(), finishedJob());

			expect(lastNotification.autoClose).toBe(false);
			expect(lastNotification.action).toBeUndefined();
		});

		it("should name the failed jobs in the summary", () => {
			const { lastNotification } = setupEndedJobs(finishedJob(), failedJob());

			expect(lastNotification).toMatchObject({ text: "1 finished, 1 failed.", status: "error" });
		});

		it("should give a summary of failed jobs only", () => {
			const { lastNotification } = setupEndedJobs(failedJob(), failedJob());

			expect(lastNotification).toMatchObject({ text: "2 failed.", status: "error" });
		});

		it("should tell the user in how many boards content is missing", () => {
			const { lastNotification } = setupEndedJobs(jobWithMissingContent(), finishedJob(), failedJob());

			expect(lastNotification).toMatchObject({
				text: "2 finished, 1 failed. 1 with missing content.",
				status: "error",
			});
		});

		it("should replace a summary with a summary of all jobs", () => {
			const { removeNotifications, lastNotification } = setupEndedJobs(finishedJob(), finishedJob(), finishedJob());

			expect(removeNotifications[1]).toHaveBeenCalledTimes(1);
			expect(lastNotification).toMatchObject({ text: "3 finished." });
		});

		it("should remove the summary when the page is closed", () => {
			const { removeNotifications, wrapper } = setupEndedJobs(finishedJob(), finishedJob());

			wrapper.unmount();

			expect(removeNotifications[1]).toHaveBeenCalledTimes(1);
		});
	});

	describe("when a job ends after the target changed and the notification of the old target is still open", () => {
		it("should keep the old notification and show a notification for this job only", async () => {
			const { endJob, notificationStore, targetId } = setup();
			const removeNotification = vi.fn();
			notificationStore.notify.mockReturnValueOnce(removeNotification);
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED, title: "Board title" });

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED, boardId: "board-id" }));
			targetId.value = "other-course-id";
			await nextTick();
			endJob(job);

			expect(removeNotification).not.toHaveBeenCalled();
			expect(notificationStore.notify.mock.calls[1][0]).toMatchObject({ text: "finished Board title" });
		});
	});

	describe("when a job ends after the user closed the notification of the import", () => {
		it("should show a notification for this job only", () => {
			const { endJob, notificationStore } = setup();
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED, title: "Board title" });

			endJob(boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED }));
			notificationStore.notify.mock.calls[0][0].onRemoved?.();
			endJob(job);

			expect(notificationStore.notify.mock.calls[1][0]).toMatchObject({ text: "finished Board title" });
		});
	});
});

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
								},
							},
						}),
					],
				},
			}
		);
		const endJob = (job: BoardImportJobResponse) => boardImportJobsStore.onJobEnded.mock.calls[0][0](job);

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

		it("should offer no action for a job without board", () => {
			const { notification } = setupFinishedJob();

			expect(notification.action).toBeUndefined();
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
});

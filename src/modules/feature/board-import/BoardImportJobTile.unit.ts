import BoardImportJobTile from "./BoardImportJobTile.vue";
import { boardImportJobResponseFactory, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { useNotificationStore } from "@data-app";
import { useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { KebabMenuAction } from "@ui-kebab-menu";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";

describe("@feature-board-import/BoardImportJobTile", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	const setup = (job: BoardImportJobResponse) => {
		const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
		const notificationStore = mockedPiniaStoreTyping(useNotificationStore);
		const wrapper = mount(BoardImportJobTile, {
			attachTo: document.body,
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.job.titleFallback": "import from {source}",
								"feature-board-import.job.progressLabel": "progress of {title}",
								"feature-board-import.job.cardCount": "{imported} of {total} cards",
								"feature-board-import.job.detailsLabel": "details of {title}",
								"feature-board-import.job.menuLabel": "menu of {title}",
								"feature-board-import.job.startNewLabel": "new import for {title}",
							},
						},
					}),
				],
			},
			props: { job },
		});
		const progressBar = wrapper.find("[data-testid='board-import-job-tile-progress']");
		const cardCount = wrapper.find("[data-testid='board-import-job-tile-count']");

		return { wrapper, progressBar, cardCount, boardImportJobsStore, notificationStore };
	};

	it("should show the title of the board", () => {
		const { wrapper } = setup(boardImportJobResponseFactory.build({ title: "Board title" }));

		expect(wrapper.find("[data-testid='board-import-job-tile-title']").text()).toBe("Board title");
	});

	it("should name the source while the job has no title", () => {
		const { wrapper } = setup(boardImportJobResponseFactory.build({ sourceType: "edumaps" }));

		expect(wrapper.find("[data-testid='board-import-job-tile-title']").text()).toBe("import from Edumaps");
	});

	it.each([BoardImportJobStatus.WAITING, BoardImportJobStatus.RUNNING])(
		"should show the status %s as text",
		(status) => {
			const { wrapper } = setup(boardImportJobResponseFactory.build({ status }));

			expect(wrapper.find("[data-testid='board-import-job-tile-status']").text()).toBe(
				`feature-board-import.job.status.${status}`
			);
		}
	);

	it("should show the progress as a part of the progress bar", () => {
		const progress = { total: 8, imported: 2 };
		const { progressBar } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(progressBar.attributes("aria-valuenow")).toBe("25");
	});

	it("should show a progress bar without a value while the job has no progress", () => {
		const { progressBar } = setup(boardImportJobResponseFactory.build());

		expect(progressBar.attributes("aria-valuenow")).toBeUndefined();
	});

	it("should show the imported cards and all cards below the progress bar", () => {
		const progress = { total: 8, imported: 2 };
		const { cardCount } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(cardCount.text()).toBe("2 of 8 cards");
	});

	it("should show no count while the job has no progress", () => {
		const { cardCount } = setup(boardImportJobResponseFactory.build());

		expect(cardCount.text()).toBe("");
	});

	it("should show no count for a board without cards", () => {
		const progress = { total: 0, imported: 0 };
		const { cardCount } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(cardCount.text()).toBe("");
	});

	it("should name the board in the label of the progress bar", () => {
		const { progressBar } = setup(boardImportJobResponseFactory.build({ title: "Board title" }));

		expect(progressBar.attributes("aria-label")).toBe("progress of Board title");
	});

	describe("when the job is failed", () => {
		const setupFailedJob = () => {
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, title: "Board title" });
			const result = setup(job);
			const clickHide = async () => {
				await result.wrapper.find("[data-testid='board-import-job-tile-menu']").trigger("click");
				await result.wrapper.findComponent(KebabMenuAction).trigger("click");
				await flushPromises();
			};

			return { ...result, job, clickHide };
		};

		it("should start a new import from the job", async () => {
			const { wrapper, job, boardImportJobsStore } = setupFailedJob();
			const button = wrapper.find("[data-testid='board-import-job-tile-start-new']");

			await button.trigger("click");

			expect(button.attributes("aria-label")).toBe("new import for Board title");
			expect(boardImportJobsStore.startNewImport).toHaveBeenCalledWith(job);
		});

		it("should align the actions to the end by default", () => {
			const { wrapper } = setupFailedJob();

			expect(wrapper.find("[data-testid='board-import-job-tile-actions']").classes()).toContain("justify-end");
		});

		it("should align the actions to the start when the page asks for it", async () => {
			const { wrapper } = setupFailedJob();

			await wrapper.setProps({ actionsAlign: "start" });

			expect(wrapper.find("[data-testid='board-import-job-tile-actions']").classes()).not.toContain("justify-end");
		});

		it("should show that the import failed, with the title of the board", () => {
			const { wrapper } = setupFailedJob();

			expect(wrapper.find("[data-testid='board-import-job-tile-status']").text()).toBe(
				"feature-board-import.job.status.failed"
			);
			expect(wrapper.find("[data-testid='board-import-job-tile-title']").text()).toBe("Board title");
		});

		it("should show no progress", () => {
			const { progressBar, cardCount } = setupFailedJob();

			expect(progressBar.exists()).toBe(false);
			expect(cardCount.exists()).toBe(false);
		});

		it("should name the board in the labels of the menu and of the details button", () => {
			const { wrapper } = setupFailedJob();

			expect(wrapper.find("[data-testid='board-import-job-tile-menu']").attributes("aria-label")).toBe(
				"menu of Board title"
			);
			expect(wrapper.find("[data-testid='board-import-job-tile-details']").attributes("aria-label")).toBe(
				"details of Board title"
			);
		});

		it("should show the details of the job when the details button is clicked", async () => {
			const { wrapper, boardImportJobsStore, job } = setupFailedJob();

			await wrapper.find("[data-testid='board-import-job-tile-details']").trigger("click");

			expect(boardImportJobsStore.showFailureDetails).toHaveBeenCalledWith(job);
		});

		it("should hide the job when the menu item is clicked", async () => {
			const { boardImportJobsStore, notificationStore, job, clickHide } = setupFailedJob();

			await clickHide();

			expect(boardImportJobsStore.hideJob).toHaveBeenCalledWith(job.id);
			expect(notificationStore.notify).not.toHaveBeenCalled();
		});

		it("should tell the user when the job cannot be hidden", async () => {
			const { boardImportJobsStore, notificationStore, clickHide } = setupFailedJob();
			boardImportJobsStore.hideJob.mockRejectedValueOnce(new Error("rejected"));

			await clickHide();

			expect(notificationStore.notify).toHaveBeenCalledWith(
				expect.objectContaining({ text: "feature-board-import.job.hideFailed", status: "error" })
			);
		});
	});
});

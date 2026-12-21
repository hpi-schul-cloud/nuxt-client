import TasksOverviewList from "./TasksOverviewList.vue";
import { taskResponseFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { TaskResponse } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { VBtn, VProgressCircular } from "vuetify/components";

const triggerIntersection = vi.hoisted(() => {
	type IntersectionCallback = (entries: { isIntersecting: boolean }[]) => void;
	let callback: IntersectionCallback | undefined;

	class MockIntersectionObserver {
		constructor(observerCallback: IntersectionCallback) {
			callback = observerCallback;
		}

		observe() {
			return undefined;
		}

		unobserve() {
			return undefined;
		}

		disconnect() {
			return undefined;
		}
	}

	Object.defineProperty(window, "IntersectionObserver", { configurable: true, value: MockIntersectionObserver });

	return (isIntersecting: boolean) => {
		callback?.([{ isIntersecting }]);
	};
});

describe("TasksOverviewList", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	const setup = (
		props: {
			tasks?: TaskResponse[];
			hasPagination?: boolean;
			isLoadingMoreItems?: boolean;
			hasLoadMoreError?: boolean;
			paginationRequestCompleted?: number;
		} = {}
	) => {
		const {
			tasks = [],
			hasPagination = false,
			isLoadingMoreItems = false,
			hasLoadMoreError = false,
			paginationRequestCompleted = 0,
		} = props;

		return mount(TasksOverviewList, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
			props: {
				tasks,
				hasPagination,
				isLoadingMoreItems,
				hasLoadMoreError,
				paginationRequestCompleted,
			},
		});
	};

	describe("when there are no tasks", () => {
		it("should render an empty list", () => {
			const wrapper = setup({ tasks: [] });

			const taskItems = wrapper.findAll("[data-testid='task-item']");
			expect(taskItems).toHaveLength(0);
		});

		it("should show empty state", () => {
			const wrapper = setup({ tasks: [] });

			expect(wrapper.text()).toContain("pages.tasks.state.empty");
		});
	});

	describe("when there are tasks", () => {
		it("should render task items for each task", () => {
			const tasks = [
				taskResponseFactory.build({ id: "1", name: "Task 1" }),
				taskResponseFactory.build({ id: "2", name: "Task 2" }),
				taskResponseFactory.build({ id: "3", name: "Task 3" }),
			];
			const wrapper = setup({ tasks });

			const taskItems = wrapper.findAll("[data-testid='task-item']");
			expect(taskItems).toHaveLength(3);
		});

		it("should not show empty state", () => {
			const tasks = [taskResponseFactory.build()];
			const wrapper = setup({ tasks });

			expect(wrapper.text()).not.toContain("pages.tasks.state.empty");
		});
	});

	describe("pagination", () => {
		it("should load more tasks only when intersecting and not already loading", async () => {
			const wrapper = setup({
				tasks: [taskResponseFactory.build()],
				hasPagination: true,
				isLoadingMoreItems: true,
			});

			triggerIntersection(false);
			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toBeUndefined();

			await wrapper.setProps({ isLoadingMoreItems: false });
			expect(wrapper.emitted("load-more-tasks")).toBeUndefined();

			await wrapper.setProps({ paginationRequestCompleted: 1 });
			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);

			await wrapper.setProps({ isLoadingMoreItems: true });
			triggerIntersection(false);
			triggerIntersection(true);
			await wrapper.setProps({ isLoadingMoreItems: false, hasLoadMoreError: true, paginationRequestCompleted: 2 });
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);

			const retryButton = wrapper.findComponent(VBtn);
			expect(retryButton.exists()).toBe(true);
			await retryButton.trigger("click");
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(2);

			await wrapper.setProps({ hasLoadMoreError: false, paginationRequestCompleted: 3 });
			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(3);
		});

		it("should continue pagination after a fast request without spinner transitions", async () => {
			const wrapper = setup({ tasks: [taskResponseFactory.build()], hasPagination: true });

			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);

			await wrapper.setProps({ paginationRequestCompleted: 1 });
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);

			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(2);
		});

		it("should not continue pagination when the sentinel moves out of view", async () => {
			const wrapper = setup({ tasks: [taskResponseFactory.build()], hasPagination: true });

			triggerIntersection(true);
			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);

			await wrapper.setProps({ paginationRequestCompleted: 1 });
			triggerIntersection(false);

			expect(wrapper.emitted("load-more-tasks")).toHaveLength(1);
		});

		it("should show spinner when loading more items", () => {
			const tasks = [taskResponseFactory.build()];
			const wrapper = setup({ tasks, hasPagination: true, isLoadingMoreItems: true });

			expect(wrapper.findComponent(VProgressCircular).exists()).toBe(true);
		});

		it("should not show spinner when not loading", () => {
			const tasks = [taskResponseFactory.build()];
			const wrapper = setup({ tasks, hasPagination: true, isLoadingMoreItems: false });

			expect(wrapper.findComponent(VProgressCircular).exists()).toBe(false);
		});

		it("should not show spinner when pagination is disabled", () => {
			const tasks = [taskResponseFactory.build()];
			const wrapper = setup({ tasks, hasPagination: false, isLoadingMoreItems: true });

			expect(wrapper.findComponent(VProgressCircular).exists()).toBe(false);
		});
	});
});

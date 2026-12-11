import ClassCreateSuccessor from "./ClassCreateSuccessor.page.vue";
import ClassForm from "@/components/administration/ClassForm.vue";
import { mockComposable } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { useClassFormOptions, useGroupClasses } from "@data-group";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { computed } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@data-group");

const useGroupClassesMock = vi.mocked(useGroupClasses);
const useClassFormOptionsMock = vi.mocked(useClassFormOptions);

describe("ClassCreateSuccessor.page", () => {
	let useGroupClassesMockHandler: Mocked<ReturnType<typeof useGroupClasses>>;
	let useClassFormOptionsMockHandler: Mocked<ReturnType<typeof useClassFormOptions>>;
	const router = createRouterMock();
	injectRouterMock(router);

	const standardProposal = {
		name: "a",
		gradeLevel: 6,
		year: "year2",
		teacherIds: ["teacher1"],
		userIds: ["student1", "student2"],
		predecessor: "class1",
	};

	beforeEach(() => {
		setActivePinia(createTestingPinia());

		useGroupClassesMockHandler = mockComposable(useGroupClasses, {
			fetchSuccessorProposal: vi.fn().mockResolvedValue(standardProposal),
			createClass: vi.fn().mockResolvedValue({ success: true, data: { _id: "new-class-123" } }),
			isMutating: computed(() => false),
		});
		useGroupClassesMock.mockReturnValue(useGroupClassesMockHandler);

		useClassFormOptionsMockHandler = mockComposable(useClassFormOptions, {
			schoolYearOptions: computed(() => [
				{ title: "2025/26", value: "year1" },
				{ title: "2026/27", value: "year2" },
			]),
			teacherOptions: computed(() => [{ title: "Max Mustermann", value: "teacher1" }]),
			defaultTeacherIds: computed(() => []),
			loadTeachers: vi.fn().mockResolvedValue(undefined),
			isAdmin: computed(() => true),
		});
		useClassFormOptionsMock.mockReturnValue(useClassFormOptionsMockHandler);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	const setup = () => {
		const wrapper = mount(ClassCreateSuccessor, {
			props: { classId: "class1" },
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
		});

		return { wrapper };
	};

	it("loads teachers and the successor proposal on mount", async () => {
		setup();
		await flushPromises();

		expect(useClassFormOptionsMockHandler.loadTeachers).toHaveBeenCalled();
		expect(useGroupClassesMockHandler.fetchSuccessorProposal).toHaveBeenCalledWith("class1");
	});

	it("prefills the form in successor mode from a standard class proposal", async () => {
		const { wrapper } = setup();
		await flushPromises();

		const form = wrapper.findComponent(ClassForm);
		expect(form.props("isSuccessor")).toBe(true);
		expect(form.props("initialData")).toEqual({
			year: "year2",
			teacherIds: ["teacher1"],
			isCustom: false,
			gradeLevel: 6,
			classSuffix: "a",
			customName: "",
			keepYear: true,
		});
	});

	describe("when the signed-in teacher is not a teacher of the original class", () => {
		it("preselects the signed-in teacher in addition to the class teachers", async () => {
			useClassFormOptionsMockHandler.defaultTeacherIds = computed(() => ["teacher2"]);

			const { wrapper } = setup();
			await flushPromises();

			expect(wrapper.findComponent(ClassForm).props("initialData")).toEqual(
				expect.objectContaining({ teacherIds: ["teacher1", "teacher2"] })
			);
		});
	});

	describe("when the signed-in teacher is already a teacher of the original class", () => {
		it("preselects the teacher only once", async () => {
			useClassFormOptionsMockHandler.defaultTeacherIds = computed(() => ["teacher1"]);

			const { wrapper } = setup();
			await flushPromises();

			expect(wrapper.findComponent(ClassForm).props("initialData")).toEqual(
				expect.objectContaining({ teacherIds: ["teacher1"] })
			);
		});
	});

	it("prefills the custom name when the proposal has no grade level", async () => {
		useGroupClassesMockHandler.fetchSuccessorProposal.mockResolvedValue({
			name: "Froschklasse",
			year: "year2",
			teacherIds: [],
			userIds: [],
			predecessor: "class1",
		});

		const { wrapper } = setup();
		await flushPromises();

		expect(wrapper.findComponent(ClassForm).props("initialData")).toEqual(
			expect.objectContaining({ isCustom: true, customName: "Froschklasse", classSuffix: "", keepYear: true })
		);
	});

	it("does not render the form when the proposal cannot be loaded", async () => {
		useGroupClassesMockHandler.fetchSuccessorProposal.mockResolvedValue(undefined);

		const { wrapper } = setup();
		await flushPromises();

		expect(wrapper.findComponent(ClassForm).exists()).toBe(false);
	});

	it("creates the class with predecessor and students and navigates to overview for admin", async () => {
		const { wrapper } = setup();
		await flushPromises();

		await wrapper.findComponent(ClassForm).vm.$emit("submit", { name: "a", gradeLevel: 6, year: "year2" });
		await flushPromises();

		expect(useGroupClassesMockHandler.createClass).toHaveBeenCalledWith({
			name: "a",
			gradeLevel: 6,
			year: "year2",
			userIds: ["student1", "student2"],
			predecessor: "class1",
		});
		expect(router.push).toHaveBeenCalledWith("/administration/groups/classes");
	});

	it("navigates to the manage page of the new class for non-admin", async () => {
		useClassFormOptionsMockHandler.isAdmin = computed(() => false);

		const { wrapper } = setup();
		await flushPromises();

		await wrapper.findComponent(ClassForm).vm.$emit("submit", { name: "a", gradeLevel: 6, year: "year2" });
		await flushPromises();

		expect(router.push).toHaveBeenCalledWith("/administration/classes/new-class-123/manage");
	});

	it("stays on the page when creating the class fails", async () => {
		useGroupClassesMockHandler.createClass.mockResolvedValue({ success: false, data: undefined });

		const { wrapper } = setup();
		await flushPromises();

		await wrapper.findComponent(ClassForm).vm.$emit("submit", { name: "a", gradeLevel: 6, year: "year2" });
		await flushPromises();

		expect(router.push).not.toHaveBeenCalled();
	});
});

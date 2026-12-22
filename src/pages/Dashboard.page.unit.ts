import DashboardPage from "./Dashboard.page.vue";
import { initializeAxios } from "@/utils/api";
import {
	createTestAppStore,
	createTestEnvStore,
	mockApi,
	mockApiResponse,
	mockAxiosInstance,
	newsResponseFactory,
} from "@@/tests/test-utils";
import { createTestSchoolStore } from "@@/tests/test-utils/factory/school-test.utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import * as serverApi from "@api-server";
import {
	NewsApiInterface,
	NewsResponse,
	Permission,
	ReleaseApiInterface,
	ReleaseItemResponse,
	RoleName,
	RuntimeConfigApiInterface,
} from "@api-server";
import { DashboardTasks, FormerMembershipsBanner } from "@feature-dashboard";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises } from "@vue/test-utils";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("DashboardPage", () => {
	let newsApi: Mocked<NewsApiInterface>;
	let releasesApi: Mocked<ReleaseApiInterface>;
	let runtimeConfigApi: Mocked<RuntimeConfigApiInterface>;
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		axiosMock = mockAxiosInstance();
		initializeAxios(axiosMock);
		setActivePinia(createTestingPinia({ stubActions: false }));

		newsApi = mockApi<NewsApiInterface>();
		releasesApi = mockApi<ReleaseApiInterface>();
		runtimeConfigApi = mockApi<RuntimeConfigApiInterface>();

		vi.spyOn(serverApi, "NewsApiFactory").mockReturnValue(newsApi);
		vi.spyOn(serverApi, "ReleaseApiFactory").mockReturnValue(releasesApi);
		vi.spyOn(serverApi, "RuntimeConfigApiFactory").mockReturnValue(runtimeConfigApi);
	});

	const setup = (options?: {
		roleName?: RoleName;
		news?: NewsResponse[];
		releaseDate?: string;
		latestReleasePublishedAt?: string;
		permissions?: Permission[];
		schoolInMaintenance?: boolean;
		schoolInMigration?: boolean;
		schoolMaterialTransferEnabled?: boolean;
	}) => {
		createTestEnvStore({ FEATURE_SCHOOL_MATERIAL_TRANSFER_ENABLED: options?.schoolMaterialTransferEnabled ?? false });
		createTestAppStore({
			me: {
				roles: options?.roleName ? [{ id: options.roleName, name: options.roleName }] : [],
				preferences: options?.releaseDate ? { releaseDate: options.releaseDate } : undefined,
				permissions: options?.permissions ?? [],
			},
		});
		createTestSchoolStore({
			schoolDetails: {
				inMaintenance: options?.schoolInMaintenance ?? false,
				inUserMigration: options?.schoolInMigration ?? false,
			},
		});

		newsApi.newsControllerFindAll.mockResolvedValue(
			mockApiResponse({
				data: { data: options?.news ?? [], total: options?.news?.length ?? 0, skip: 0, limit: 4 },
			})
		);

		const releaseData = options?.latestReleasePublishedAt
			? [{ id: "release-1", publishedAt: options.latestReleasePublishedAt } as ReleaseItemResponse]
			: [];

		releasesApi.releasesControllerGetReleases.mockResolvedValue(
			mockApiResponse({
				data: { data: releaseData, total: releaseData.length, skip: 0, limit: 1 },
			})
		);

		const wrapper = mount(DashboardPage, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: ["DashboardTasks", "FormerMembershipsBanner"],
			},
		});

		return { wrapper };
	};

	it("renders the dashboard title", async () => {
		const { wrapper } = setup();
		await flushPromises();

		expect(wrapper.find("[data-testid='dashboard-title']").exists()).toBe(true);
	});

	describe("dashboard news", () => {
		it("shows empty state when no news", async () => {
			const { wrapper } = setup({ news: [] });
			await flushPromises();

			expect(wrapper.find("[data-testid='empty-state-news']").exists()).toBe(true);
		});

		it("shows news cards when news exist", async () => {
			const news = [newsResponseFactory.build(), newsResponseFactory.build()];
			const { wrapper } = setup({ news });
			await flushPromises();

			const newsCards = wrapper.findAll("[data-testid^='news-card-item-']");
			expect(newsCards).toHaveLength(news.length);
			expect(wrapper.find("[data-testid='news-section']").exists()).toBe(true);
			expect(wrapper.find("[data-testid='show-all-news']").exists()).toBe(true);
		});
	});

	describe("former memberships banner", () => {
		it("shows the banner for teachers when the school material transfer feature is enabled", async () => {
			const { wrapper } = setup({ roleName: RoleName.TEACHER, schoolMaterialTransferEnabled: true });
			await flushPromises();

			expect(wrapper.findComponent(FormerMembershipsBanner).exists()).toBe(true);
		});

		it("does not show the banner for teachers when the school material transfer feature is disabled", async () => {
			const { wrapper } = setup({ roleName: RoleName.TEACHER, schoolMaterialTransferEnabled: false });
			await flushPromises();

			expect(wrapper.findComponent(FormerMembershipsBanner).exists()).toBe(false);
		});

		it("does not show the banner for students", async () => {
			const { wrapper } = setup({ roleName: RoleName.STUDENT, schoolMaterialTransferEnabled: true });
			await flushPromises();

			expect(wrapper.findComponent(FormerMembershipsBanner).exists()).toBe(false);
		});
	});

	describe("dashboard tasks", () => {
		it("shows DashboardTasks for teachers", async () => {
			const { wrapper } = setup({ roleName: RoleName.TEACHER });
			await flushPromises();

			expect(wrapper.findComponent(DashboardTasks).exists()).toBe(true);
		});

		it("shows DashboardTasks for students", async () => {
			const { wrapper } = setup({ roleName: RoleName.STUDENT });
			await flushPromises();

			expect(wrapper.findComponent(DashboardTasks).exists()).toBe(true);
		});

		it("does not show DashboardTasks for other roles", async () => {
			const { wrapper } = setup();
			await flushPromises();

			expect(wrapper.findComponent(DashboardTasks).exists()).toBe(false);
		});
	});

	describe("inMaintenanceOrMigrationText", () => {
		it("shows migration warning for admin with IMPORT_USER_VIEW permission when school is in migration", async () => {
			const { wrapper } = setup({
				roleName: RoleName.ADMINISTRATOR,
				permissions: [Permission.IMPORT_USER_VIEW],
				schoolInMigration: true,
			});
			await flushPromises();

			const warningAlert = wrapper.findComponent("[data-testid='maintenance-migration-alert']");
			expect(warningAlert.exists()).toBe(true);
			expect(warningAlert.text()).toContain("loggedin.text.schoolInMigrationModeStarted");
		});

		it("shows maintenance warning for admin when school is in maintenance", async () => {
			const { wrapper } = setup({
				roleName: RoleName.ADMINISTRATOR,
				schoolInMaintenance: true,
			});
			await flushPromises();

			const warningAlert = wrapper.findComponent("[data-testid='maintenance-migration-alert']");
			expect(warningAlert.exists()).toBe(true);
			expect(warningAlert.text()).toContain("loggedin.text.schoolInTransferPhaseStartNew");
		});

		it("does not show maintenance or migration warning when school is neither in maintenance nor migration", async () => {
			const { wrapper } = setup({
				roleName: RoleName.ADMINISTRATOR,
			});
			await flushPromises();

			const warningAlert = wrapper.findComponent("[data-testid='maintenance-migration-alert']");
			expect(warningAlert.exists()).toBe(false);
			expect(wrapper.text()).not.toContain("loggedin.text.schoolInMigrationModeStarted");
			expect(wrapper.text()).not.toContain("loggedin.text.schoolInTransferPhaseStartNew");
		});
	});
});

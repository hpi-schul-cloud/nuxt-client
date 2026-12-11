import { BoardImportSource } from "./board-import-source";
import { useBoardImportSources } from "./board-import-sources.composable";
import { createTestEnvStore } from "@@/tests/test-utils";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { reactive, ref } from "vue";

const mockRuntimeConfig = ref<Record<string, unknown>>({});
vi.mock("@data-runtime-config", () => ({
	useRuntimeConfigStore: () => reactive({ runtimeConfig: mockRuntimeConfig }),
}));

describe("useBoardImportSources", () => {
	const setup = (options?: { isFeatureEnabled?: boolean; runtimeConfig?: Record<string, unknown> }) => {
		setActivePinia(createTestingPinia());
		createTestEnvStore({ FEATURE_BOARD_IMPORT_ENABLED: options?.isFeatureEnabled ?? true });
		mockRuntimeConfig.value = options?.runtimeConfig ?? {};

		const { enabledSources, isBoardImportAvailable } = useBoardImportSources();

		return { enabledSources, isBoardImportAvailable };
	};

	describe("when the switches are not loaded", () => {
		it("should offer all sources", () => {
			const { enabledSources, isBoardImportAvailable } = setup();

			expect(enabledSources.value).toEqual(Object.values(BoardImportSource));
			expect(isBoardImportAvailable.value).toBe(true);
		});
	});

	describe("when a source is switched off", () => {
		it("should offer only the other sources", () => {
			const { enabledSources, isBoardImportAvailable } = setup({
				runtimeConfig: {
					BOARD_IMPORT_EDUMAPS_ENABLED: true,
					BOARD_IMPORT_TASKCARDS_ENABLED: false,
					BOARD_IMPORT_PADLET_ENABLED: true,
				},
			});

			expect(enabledSources.value).toEqual([BoardImportSource.EDUMAPS, BoardImportSource.PADLET]);
			expect(isBoardImportAvailable.value).toBe(true);
		});
	});

	describe("when a switch changes", () => {
		it("should update the sources", () => {
			const { enabledSources } = setup();

			mockRuntimeConfig.value = { BOARD_IMPORT_PADLET_ENABLED: false };

			expect(enabledSources.value).toEqual([BoardImportSource.EDUMAPS, BoardImportSource.TASKCARDS]);
		});
	});

	describe("when all sources are switched off", () => {
		it("should not make the import available", () => {
			const { enabledSources, isBoardImportAvailable } = setup({
				runtimeConfig: {
					BOARD_IMPORT_EDUMAPS_ENABLED: false,
					BOARD_IMPORT_TASKCARDS_ENABLED: false,
					BOARD_IMPORT_PADLET_ENABLED: false,
				},
			});

			expect(enabledSources.value).toEqual([]);
			expect(isBoardImportAvailable.value).toBe(false);
		});
	});

	describe("when the feature is switched off", () => {
		it("should not make the import available", () => {
			const { isBoardImportAvailable } = setup({ isFeatureEnabled: false });

			expect(isBoardImportAvailable.value).toBe(false);
		});
	});
});

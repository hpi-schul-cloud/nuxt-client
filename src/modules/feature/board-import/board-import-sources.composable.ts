import { BoardImportSource } from "./board-import-source";
import { useEnvConfig } from "@data-env";
import { useRuntimeConfigStore } from "@data-runtime-config";
import { computed } from "vue";

// Must match the switch keys of the sources in the server.
const SOURCE_SWITCH_KEYS: Record<BoardImportSource, string> = {
	[BoardImportSource.EDUMAPS]: "BOARD_IMPORT_EDUMAPS_ENABLED",
	[BoardImportSource.TASKCARDS]: "BOARD_IMPORT_TASKCARDS_ENABLED",
	[BoardImportSource.PADLET]: "BOARD_IMPORT_PADLET_ENABLED",
};

export const useBoardImportSources = () => {
	const runtimeConfigStore = useRuntimeConfigStore();
	const envConfig = useEnvConfig();

	// A switch without a loaded value counts as on. The server rejects the start for a source that is off.
	const enabledSources = computed(() =>
		Object.values(BoardImportSource).filter(
			(source) => runtimeConfigStore.runtimeConfig[SOURCE_SWITCH_KEYS[source]] !== false
		)
	);

	const isBoardImportAvailable = computed(
		() => envConfig.value.FEATURE_BOARD_IMPORT_ENABLED && enabledSources.value.length > 0
	);

	return { enabledSources, isBoardImportAvailable };
};

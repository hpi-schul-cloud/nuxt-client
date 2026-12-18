import { DevServerProxy } from "./config/vite/dev-server-proxy-plugin";
import { HelpContent } from "./config/vite/help-content-plugin";
import { CspNoncePlaceholder } from "./config/vite/nonce-placeholder-plugin";
import { generateAliases } from "./config/vite/theme-aliases";
import { ThemeResolver } from "./config/vite/theme-resolver-plugin";
import { getTsconfigAliases } from "./config/vite/tsconfig-aliases";
import Vue from "@vitejs/plugin-vue";
import { defineConfig, type UserConfig } from "vite";
import VueDevTools from "vite-plugin-vue-devtools";
import Vuetify, { transformAssetUrls } from "vite-plugin-vuetify";

export default defineConfig(async (): Promise<UserConfig> => {
	const replacements = await generateAliases(__dirname);
	const tsconfigAliases = getTsconfigAliases();

	return {
		plugins: [
			HelpContent(),
			Vue({
				template: {
					transformAssetUrls,
					compilerOptions: {
						isCustomElement: (tag) => tag.startsWith("h5p-"),
					},
				},
			}),
			VueDevTools(),
			Vuetify({
				autoImport: true,
				styles: {
					configFile: "src/styles/settings.scss",
				},
			}),
			DevServerProxy(),
			ThemeResolver(replacements),
			CspNoncePlaceholder("**CSP_NONCE**"),
		],
		optimizeDeps: {
			include: [
				"axios",
				"dayjs",
				"sortablejs",
				"socket.io-client",
				"focus-trap",
				"maska",
				"vuedraggable",
				"@vueuse/core",
				"@vueuse/integrations",
				"@vueuse/components",
			],
			exclude: ["vuetify"],
		},
		define: { "process.env": {} },
		resolve: {
			alias: [
				...tsconfigAliases,
				// any additional aliases
			],
			extensions: [".js", ".json", ".jsx", ".mjs", ".ts", ".tsx", ".vue"],
		},
		build: {
			assetsDir: "_nuxt",
		},
		server: {
			port: 4000,
		},
		css: {
			preprocessorOptions: {
				sass: {
					// Add Sass options here if needed
				},
				scss: {
					// Add SCSS options here if needed
				},
			},
		},
	};
});

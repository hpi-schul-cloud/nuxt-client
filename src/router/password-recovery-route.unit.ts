import { routes } from "./routes";
import { isVueClient } from "./vue-client-route";
import { createMemoryHistory, createRouter } from "vue-router";

describe("password recovery routing", () => {
	const route = routes.find((candidate) => candidate.name === "password-recovery")!;
	const router = createRouter({ history: createMemoryHistory(), routes: [route] });

	it.each([
		["/pwrecovery", undefined],
		["/pwrecovery/", undefined],
		["/pwrecovery/legacy-token", "legacy-token"],
		["/pwrecovery#token=fragment-token", "fragment-token"],
		["/pwrecovery#token=", ""],
		["/pwrecovery/invalid.token", "invalid.token"],
	])("supplies the token from %s to the recovery page", (url, token) => {
		const resolved = router.resolve(url);
		expect(isVueClient(resolved.path)).toBe(true);
		expect(resolved.name).toBe("password-recovery");
		if (typeof route.props !== "function") throw new Error("Recovery route must map props");
		expect(route.props({ ...resolved, name: "password-recovery" })).toEqual({ token });
	});
});

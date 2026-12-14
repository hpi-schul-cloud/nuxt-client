import { routes } from "./routes";

describe("help routes", () => {
	it.each(["help", "help-search", "help-first-steps", "help-topic", "help-article", "help-guide"])(
		"route %s is public, so the help works without login",
		(name) => {
			const route = routes.find((r) => r.name === name);
			expect(route?.meta?.isPublic).toBe(true);
		}
	);
});

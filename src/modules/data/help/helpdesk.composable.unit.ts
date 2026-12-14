import { useHelpdesk } from "./helpdesk.composable";
import { initializeAxios } from "@/utils/api";
import { mockAxiosInstance } from "@@/tests/test-utils";
import { createTestingPinia } from "@pinia/testing";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("useHelpdesk", () => {
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		axiosMock = mockAxiosInstance();
		initializeAxios(axiosMock);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("sendMessage", () => {
		it.each(["problem", "wish"] as const)("should post the form data to the %s endpoint", async (type) => {
			axiosMock.post.mockResolvedValue({ data: {} });
			const formData = new FormData();
			const { sendMessage } = useHelpdesk();

			const success = await sendMessage(type, formData);

			expect(axiosMock.post).toHaveBeenCalledWith(`/v3/helpdesk/${type}`, formData);
			expect(success).toBe(true);
		});

		it("should return false when the request fails", async () => {
			axiosMock.post.mockRejectedValue(new Error("error"));
			const { sendMessage } = useHelpdesk();

			const success = await sendMessage("problem", new FormData());

			expect(success).toBe(false);
		});
	});
});

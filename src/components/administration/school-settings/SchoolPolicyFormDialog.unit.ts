import SchoolPolicyFormDialog from "./SchoolPolicyFormDialog.vue";
import { schoolFactory } from "@@/tests/test-utils";
import { createTestSchoolStore } from "@@/tests/test-utils/factory/school-test.utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { createTestingPinia } from "@pinia/testing";
import { SvsDialog } from "@ui-dialog";
import { flushPromises, mount, VueWrapper } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { VFileInput } from "vuetify/components";

vi.mock("@/utils/fileHelper", () => ({ toBase64: vi.fn().mockResolvedValue("data:application/pdf;base64,AAA") }));

describe("SchoolPolicyFormDialog", () => {
	const mockSchool = schoolFactory.build();

	beforeEach(() => {
		setActivePinia(createTestingPinia());
		createTestSchoolStore({ schoolDetails: mockSchool });
	});

	const setup = () => {
		const wrapper = mount(SchoolPolicyFormDialog, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
			props: { isOpen: true },
		});

		return { wrapper };
	};

	const triggerValidFileInput = async (wrapper: VueWrapper) => {
		const file = new File(["dummy"], "FileName.pdf", {
			type: "application/pdf",
		});
		const fileInput = wrapper.findComponent(VFileInput);

		await fileInput.setValue(file);
		await flushPromises();
	};

	const triggerConfirm = async (wrapper: VueWrapper) => {
		const dialog = wrapper.findComponent(SvsDialog);
		dialog.vm.$emit("confirm");
		await flushPromises();
	};

	describe("when form is not valid", () => {
		it("should not emit 'close'", () => {
			const { wrapper } = setup();

			expect(wrapper.emitted()).not.toHaveProperty("close");
		});

		it("should focus input field when it is the first invalid input", async () => {
			const { wrapper } = setup();
			const fileInput = wrapper.findComponent(VFileInput);
			const input = fileInput.find("input").element;

			await triggerConfirm(wrapper);

			expect(document.activeElement).toEqual(input);
		});
	});

	describe("file input validation", () => {
		it("should not show an error when the input loses focus before a file was selected", async () => {
			const { wrapper } = setup();
			const fileInput = wrapper.findComponent(VFileInput);

			await fileInput.find("input").trigger("focus");
			await fileInput.find("input").trigger("blur");
			await flushPromises();

			expect(fileInput.text()).not.toContain("common.validation.file");
			expect(fileInput.classes()).not.toContain("v-input--error");
		});

		it("should show error message when no file is uploaded", async () => {
			const { wrapper } = setup();
			const fileInput = wrapper.findComponent(VFileInput);

			await triggerConfirm(wrapper);

			expect(fileInput.text()).toContain("common.validation.file");
		});

		it("should show error message when file is not a PDF", async () => {
			const { wrapper } = setup();
			const file = new File(["dummy"], "FileName.txt", {
				type: "text/plain",
			});
			const fileInput = wrapper.findComponent(VFileInput);

			await fileInput.setValue(file);
			await flushPromises();

			expect(fileInput.text()).toContain("pages.administration.school.index.schoolPolicy.validation.notPdf");
		});

		it("should show error message when file exceeds size limit", async () => {
			const { wrapper } = setup();
			const fileWithInvalidSize = new File([new Uint8Array(5000000)], "FileName.pdf", { type: "application/pdf" });
			const fileInput = wrapper.findComponent(VFileInput);

			await fileInput.setValue(fileWithInvalidSize);
			await flushPromises();

			expect(fileInput.text()).toContain("pages.administration.school.index.schoolPolicy.validation.fileTooBig");
		});
	});

	describe("when form is valid", () => {
		describe("when confirm button is clicked", () => {
			it("should emit 'confirm' with new consent version and emit 'close'", async () => {
				const { wrapper } = setup();

				await triggerValidFileInput(wrapper);
				await triggerConfirm(wrapper);

				const confirmEvent = wrapper.emitted("confirm");
				expect(confirmEvent).toHaveLength(1);
				expect(confirmEvent).toEqual([
					[
						{
							schoolId: mockSchool.id,
							title: "pages.administration.school.index.schoolPolicy.fileName",
							consentText: "",
							consentTypes: ["privacy"],
							publishedAt: expect.any(String),
							consentData: "data:application/pdf;base64,AAA",
						},
					],
				]);
				expect(wrapper.emitted()).toHaveProperty("close");
			});

			it("should clear file input after successful submission", async () => {
				const { wrapper } = setup();
				const fileInput = wrapper.findComponent(VFileInput);

				await triggerValidFileInput(wrapper);
				await triggerConfirm(wrapper);

				expect(fileInput.props("modelValue")).toBeNull();
			});
		});
	});

	describe("when cancel button is clicked", () => {
		it("should emit 'close'", async () => {
			const { wrapper } = setup();

			const dialog = wrapper.findComponent(SvsDialog);
			dialog.vm.$emit("cancel");
			await flushPromises();

			expect(wrapper.emitted()).toHaveProperty("close");
		});

		it("should clear file input", async () => {
			const { wrapper } = setup();
			const fileInput = wrapper.findComponent(VFileInput);

			await triggerValidFileInput(wrapper);

			const dialog = wrapper.findComponent(SvsDialog);
			dialog.vm.$emit("cancel");
			await flushPromises();

			expect(fileInput.props("modelValue")).toBeNull();
		});
	});
});

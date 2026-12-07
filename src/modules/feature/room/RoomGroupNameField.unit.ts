import RoomGroupNameField from "./RoomGroupNameField.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { flushPromises } from "@vue/test-utils";
import { ComponentProps } from "vue-component-type-helpers";
import { VTextField } from "vuetify/components";

describe("RoomGroupNameField", () => {
	let wrapper: ReturnType<typeof mount<typeof RoomGroupNameField>> | undefined;

	afterEach(() => {
		wrapper?.unmount();
	});

	const setup = (props: Partial<ComponentProps<typeof RoomGroupNameField>> = {}) => {
		wrapper = mount(RoomGroupNameField, {
			props: { existingGroups: [{ id: "group-1", name: "Informatik" }], ...props },
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
			attachTo: document.body,
		});
		return wrapper;
	};

	const input = () => wrapper!.get<HTMLInputElement>("[data-testid='room-group-name-input'] input");
	const error = () => wrapper!.get("[data-testid='room-group-name-error']");
	const counter = () => wrapper!.find("[data-testid='room-group-name-counter']");

	const typeName = async (value: string) => {
		await input().setValue(value);
		await flushPromises();
	};

	const blur = async () => {
		await input().trigger("blur");
		await flushPromises();
	};

	describe("counter", () => {
		it("appears only once the name comes close to the limit, counted in code points", async () => {
			setup();
			await typeName("😀".repeat(79));
			expect(counter().exists()).toBe(false);

			await typeName("😀".repeat(80));
			expect(counter().text()).toBe("80 / 100");
		});

		it("is hidden from screen readers and lies outside of any live region and description", async () => {
			setup();
			await typeName("a".repeat(90));

			expect(counter().attributes("aria-hidden")).toBe("true");
			expect(counter().element.closest("[aria-live]")).toBeNull();
			expect(wrapper!.find("[data-testid='room-group-name-input'] .v-input__details").exists()).toBe(false);
			expect(input().attributes("aria-describedby")).toBeUndefined();
		});
	});

	describe("errors", () => {
		it("reports a too long name at once and links it to the input", async () => {
			setup();
			await typeName("a".repeat(101));

			expect(error().text()).toBe("pages.rooms.groups.validation.TOO_LONG");
			expect(error().attributes("aria-live")).toBe("polite");
			expect(input().attributes("aria-invalid")).toBe("true");
			expect(input().attributes("aria-describedby")).toBe(error().attributes("id"));
			expect(wrapper!.findComponent(VTextField).props("error")).toBe(true);
		});

		it("checks other errors on blur instead of with every keystroke", async () => {
			setup();
			await typeName("Informati");
			await typeName("Informatik");
			expect(error().text()).toBe("");
			expect(input().attributes("aria-invalid")).toBe("false");

			await blur();
			expect(error().text()).toBe("pages.rooms.groups.validation.DUPLICATE");
		});

		it("follows the input once an error was shown", async () => {
			setup();
			await typeName("Informatik");
			await blur();

			await typeName("Informatik 2");
			expect(error().text()).toBe("");
			expect(input().attributes("aria-describedby")).toBeUndefined();

			await typeName("informatik");
			expect(error().text()).toBe("pages.rooms.groups.validation.DUPLICATE");
		});

		it("does not ask for a name when an untouched field is left", async () => {
			setup();
			await blur();

			expect(error().text()).toBe("");
		});

		it("asks for a name after the user cleared it and left the field", async () => {
			setup();
			await typeName("Mathe");
			await typeName("  ");
			await blur();

			expect(error().text()).toBe("pages.rooms.groups.validation.REQUIRED");
		});

		it("shows and asks to clear a server error", async () => {
			setup({ serverError: "LIMIT" });
			expect(error().text()).toBe("pages.rooms.groups.validation.LIMIT");

			await typeName("Mathe");
			expect(wrapper!.emitted("clear-server-error")).toHaveLength(1);
		});
	});

	describe("validate", () => {
		it("shows the error and resolves to undefined for an invalid name", async () => {
			setup();

			expect(wrapper!.vm.validate()).toBeUndefined();
			await flushPromises();
			expect(error().text()).toBe("pages.rooms.groups.validation.REQUIRED");
		});

		it("resolves to the normalized name", async () => {
			setup();
			await typeName("  Deutsch  ");

			expect(wrapper!.vm.validate()).toBe("Deutsch");
		});

		it("does not accept a name the server rejected until it was changed", async () => {
			setup({ serverError: "DUPLICATE" });
			await wrapper!.setProps({ modelValue: "Mathe" });

			expect(wrapper!.vm.validate()).toBeUndefined();
		});

		it("does not report a saved name as a duplicate of itself", async () => {
			setup();
			await typeName("Deutsch");
			expect(wrapper!.vm.validate()).toBe("Deutsch");

			await wrapper!.setProps({
				existingGroups: [
					{ id: "group-1", name: "Informatik" },
					{ id: "group-2", name: "Deutsch" },
				],
			});
			expect(error().text()).toBe("");
		});

		it("checks again on the next attempt, e.g. when the saved name became a duplicate after a reload", async () => {
			setup();
			await typeName("Deutsch");
			expect(wrapper!.vm.validate()).toBe("Deutsch");
			await wrapper!.setProps({
				existingGroups: [
					{ id: "group-1", name: "Informatik" },
					{ id: "group-2", name: "Deutsch" },
				],
			});

			expect(wrapper!.vm.validate()).toBeUndefined();
			await flushPromises();
			expect(error().text()).toBe("pages.rooms.groups.validation.DUPLICATE");
			expect(input().attributes("aria-invalid")).toBe("true");
		});

		it("forgets shown errors on reset", async () => {
			setup();
			wrapper!.vm.validate();
			await flushPromises();

			wrapper!.vm.reset();
			await flushPromises();
			expect(error().text()).toBe("");
		});
	});

	it("emits submit on Enter, but not while an IME composition is running", async () => {
		setup();
		await typeName("日本語");

		await input().trigger("keydown", { key: "Enter", isComposing: true });
		await input().trigger("keydown", { key: "Enter", keyCode: 229 });
		expect(wrapper!.emitted("submit")).toBeUndefined();

		await input().trigger("keydown", { key: "Enter" });
		expect(wrapper!.emitted("submit")).toHaveLength(1);
	});

	it("can be focused from outside", () => {
		setup();

		wrapper!.vm.focus();

		expect(document.activeElement).toBe(input().element);
	});

	it("labels the input and can be made read only", () => {
		setup({ readonly: true, testId: "room-move-new-group-name" });

		const field = wrapper!.getComponent(VTextField);
		expect(field.props("label")).toBe("pages.rooms.groups.dialog.name.label");
		expect(field.props("readonly")).toBe(true);
		expect(field.attributes("data-testid")).toBe("room-move-new-group-name");
	});
});

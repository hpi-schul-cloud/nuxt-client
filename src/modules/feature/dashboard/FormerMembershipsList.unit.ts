import FormerMembershipsList from "./FormerMembershipsList.vue";
import * as confirmDialogUtils from "@/utils/confirmation-dialog.utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { FormerMembershipType } from "@api-server";
import { useFormerMembershipStore } from "@data-app";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

describe("FormerMembershipsList", () => {
	const mockItems = [
		{
			type: FormerMembershipType.COURSE,
			refId: "c-1",
			name: "Mathe 10",
			schoolId: "s-1",
			schoolName: "Alte Schule",
		},
		{
			type: FormerMembershipType.ROOM,
			refId: "r-1",
			name: "Projektraum",
			schoolId: "s-1",
			schoolName: "Alte Schule",
		},
	];

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
	});

	const setup = () => {
		const store = useFormerMembershipStore();
		store.items = [...mockItems];

		const wrapper = mount(FormerMembershipsList, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
			},
		});
		return { wrapper, store };
	};

	it("renders former membership items with name, school, and actions", () => {
		const { wrapper } = setup();

		const items = wrapper.findAll("[data-testid='former-membership-item']");
		expect(items).toHaveLength(2);

		const names = wrapper.findAll("[data-testid='former-membership-name']");
		expect(names[0].text()).toBe("Mathe 10");
		expect(names[1].text()).toBe("Projektraum");

		const schools = wrapper.findAll("[data-testid='former-membership-school']");
		expect(schools[0].text()).toBe("Alte Schule");
	});

	it("calls transferMembership on transfer button click", async () => {
		const { wrapper, store } = setup();
		const transferSpy = vi.spyOn(store, "transferMembership").mockResolvedValue(true);

		const transferBtns = wrapper.findAll("[data-testid='former-membership-transfer-btn']");
		await transferBtns[0].trigger("click");

		expect(transferSpy).toHaveBeenCalledWith("course", "c-1", "Mathe 10");
	});

	it("calls discardMembership after the discard was confirmed", async () => {
		const { wrapper, store } = setup();
		const discardSpy = vi.spyOn(store, "discardMembership").mockResolvedValue(true);
		vi.spyOn(confirmDialogUtils, "askConfirmation").mockResolvedValue(true);

		const discardBtns = wrapper.findAll("[data-testid='former-membership-discard-btn']");
		await discardBtns[0].trigger("click");
		await flushPromises();

		expect(discardSpy).toHaveBeenCalledWith("course", "c-1", "Mathe 10");
	});

	it("does not call discardMembership when the confirmation was cancelled", async () => {
		const { wrapper, store } = setup();
		const discardSpy = vi.spyOn(store, "discardMembership").mockResolvedValue(true);
		vi.spyOn(confirmDialogUtils, "askConfirmation").mockResolvedValue(false);

		const discardBtns = wrapper.findAll("[data-testid='former-membership-discard-btn']");
		await discardBtns[0].trigger("click");
		await flushPromises();

		expect(discardSpy).not.toHaveBeenCalled();
	});

	it("names the item in the accessible labels of the row actions", () => {
		const { wrapper } = setup();

		const transferBtn = wrapper.find("[data-testid='former-membership-transfer-btn']");
		const discardBtn = wrapper.find("[data-testid='former-membership-discard-btn']");

		expect(transferBtn.attributes("aria-label")).toBeDefined();
		expect(discardBtn.attributes("aria-label")).toBeDefined();
	});

	it("shows a hint for an item whose transfer takes longer", async () => {
		const { wrapper, store } = setup();
		expect(wrapper.find("[data-testid='former-membership-slow-hint']").exists()).toBe(false);

		vi.spyOn(store, "isItemSlow").mockImplementation((_type, refId) => refId === "c-1");
		store.items = [...mockItems];
		await wrapper.vm.$nextTick();

		expect(wrapper.findAll("[data-testid='former-membership-slow-hint']")).toHaveLength(1);
	});

	it("keeps the actions of the other items enabled while one item is processed", async () => {
		const { wrapper, store } = setup();
		vi.spyOn(store, "isItemProcessing").mockImplementation((_type, refId) => refId === "c-1");
		store.items = [...mockItems];
		await wrapper.vm.$nextTick();

		const transferBtns = wrapper.findAll("[data-testid='former-membership-transfer-btn']");
		expect(transferBtns[0].attributes("disabled")).toBeDefined();
		expect(transferBtns[1].attributes("disabled")).toBeUndefined();
	});
});

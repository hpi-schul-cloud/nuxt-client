import { useGroupClasses } from "./group-classes.composable";
import { Pagination } from "@/types/common/commons";
import { SortOrder } from "@/types/enum/sort-order.enum";
import { initializeAxios, mapAxiosErrorToResponseError } from "@/utils/api";
import {
	axiosErrorFactory,
	classInfoResponseFactory,
	classInfoSearchListResponseFactory,
	expectNotification,
	mockApi,
	mockAxiosInstance,
} from "@@/tests/test-utils";
import { classInfoFactory } from "@@/tests/test-utils/factory/classInfoFactory";
import { mockApiResponse } from "@@/tests/test-utils/mockApiResponse";
import * as serverApi from "@api-server";
import { GroupApiInterface, GroupControllerFindClassesSortOrder, SchoolYearQueryType } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("GroupModule", () => {
	let apiMock: Mocked<GroupApiInterface>;
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		apiMock = mockApi<GroupApiInterface>();
		axiosMock = mockAxiosInstance();

		initializeAxios(axiosMock);
		vi.spyOn(serverApi, "GroupApiFactory").mockReturnValue(apiMock);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("loadClassesForSchool", () => {
		describe("when the api returns a response", () => {
			const setup = () => {
				const classes = [
					classInfoResponseFactory.build({
						synchronizedCourses: [
							{
								id: "courseId",
								name: "courseName",
							},
						],
					}),
				];
				const sortBy = "name";
				const sortOrder: SortOrder = SortOrder.ASC;
				const pagination: Pagination = {
					limit: 10,
					skip: 0,
					total: 25,
				};

				const response = classInfoSearchListResponseFactory.build({
					data: classes,
					total: pagination.total,
					skip: pagination.skip,
					limit: pagination.limit,
				});

				apiMock.groupControllerFindClasses.mockResolvedValue(mockApiResponse({ data: response }));

				return {
					response,
					classes,
					sortBy,
					sortOrder,
					pagination,
				};
			};

			it("should update the classes", async () => {
				const { pagination, sortBy, sortOrder } = setup();
				const { fetchClassesForSchool } = useGroupClasses();

				await fetchClassesForSchool();

				expect(apiMock.groupControllerFindClasses).toHaveBeenCalledWith(
					pagination.skip,
					pagination.limit,
					sortOrder,
					sortBy,
					undefined
				);
			});

			it("should pass descending sort order to the api", async () => {
				const { pagination, sortBy } = setup();
				const { fetchClassesForSchool, sortOrder } = useGroupClasses();
				sortOrder.value = SortOrder.DESC;

				await fetchClassesForSchool();

				expect(apiMock.groupControllerFindClasses).toHaveBeenCalledWith(
					pagination.skip,
					pagination.limit,
					GroupControllerFindClassesSortOrder.DESC,
					sortBy,
					undefined
				);
			});

			it("should set the state", async () => {
				const { classes: expectedClasses, pagination: expectedPagination } = setup();
				const { fetchClassesForSchool, classes, pagination } = useGroupClasses();

				await fetchClassesForSchool();

				expect(classes.value).toEqual(expectedClasses);
				expect(pagination.value).toEqual(expectedPagination);
			});
		});

		describe("when the api returns an error", () => {
			const setup = () => {
				const error = axiosErrorFactory.build();
				const apiError = mapAxiosErrorToResponseError(error);

				apiMock.groupControllerFindClasses.mockRejectedValue(error);

				return {
					apiError,
				};
			};

			it("should noitify error", async () => {
				const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(vi.fn());
				setup();
				const { fetchClassesForSchool } = useGroupClasses();

				await fetchClassesForSchool();

				expectNotification("error");

				consoleErrorSpy.mockRestore();
			});
		});
	});

	describe("deleteClass", () => {
		describe("when called", () => {
			const setup = () => {
				const existingClasses = classInfoFactory.buildList(2);
				const { deleteClass, classes } = useGroupClasses();

				classes.value = existingClasses;

				apiMock.groupControllerFindClasses.mockResolvedValue(
					mockApiResponse({ data: classInfoSearchListResponseFactory.build({}) })
				);

				return { existingClasses, deleteClass };
			};

			it("should delete the class", async () => {
				const { deleteClass, existingClasses } = setup();

				await deleteClass({
					classId: existingClasses[0].id,
					query: SchoolYearQueryType.CURRENT_YEAR,
				});

				expect(axiosMock.delete).toHaveBeenCalled();
			});

			it("should fetch classes for school", async () => {
				const { deleteClass, existingClasses } = setup();

				await deleteClass({
					classId: existingClasses[0].id,
					query: SchoolYearQueryType.CURRENT_YEAR,
				});

				expect(apiMock.groupControllerFindClasses).toHaveBeenCalled();
			});
		});

		describe("when an error occurs during the api call", () => {
			let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

			beforeEach(() => {
				consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(vi.fn());
			});

			afterEach(() => {
				consoleErrorSpy.mockRestore();
			});

			const setup = () => {
				const existingClasses = classInfoFactory.buildList(2);
				const { deleteClass, classes } = useGroupClasses();
				classes.value = existingClasses;

				const error = axiosErrorFactory.build();
				axiosMock.delete.mockRejectedValue(error);

				return {
					existingClasses,
					classes,
					deleteClass,
				};
			};

			it("should notify error", async () => {
				const { existingClasses, deleteClass } = setup();

				await deleteClass({
					classId: existingClasses[0].id,
					query: SchoolYearQueryType.CURRENT_YEAR,
				});
				expectNotification("error");
			});

			it("should not remove the class", async () => {
				const { deleteClass, existingClasses, classes } = setup();

				await deleteClass({
					classId: existingClasses[0].id,
					query: SchoolYearQueryType.CURRENT_YEAR,
				});

				expect(classes.value).toEqual(existingClasses);
			});
		});
	});

	describe("fetchClassById", () => {
		it("calls GET /v1/classes/:id and returns data", async () => {
			const mockData = { _id: "class1", name: "5a", gradeLevel: 5 };
			axiosMock.get.mockResolvedValue({ data: mockData });

			const { fetchClassById } = useGroupClasses();
			const result = await fetchClassById("class1", { $populate: ["teacherIds", "userIds"] });

			expect(axiosMock.get).toHaveBeenCalledWith("/v1/classes/class1", {
				params: { $populate: ["teacherIds", "userIds"] },
			});
			expect(result).toEqual(mockData);
		});
	});

	describe("fetchSuccessorProposal", () => {
		it("calls GET /v1/classes/successor/:id and returns data", async () => {
			const proposal = { name: "a", gradeLevel: 6, year: "year2", predecessor: "class1", userIds: ["s1"] };
			axiosMock.get.mockResolvedValue({ data: proposal });

			const { fetchSuccessorProposal } = useGroupClasses();
			const result = await fetchSuccessorProposal("class1");

			expect(axiosMock.get).toHaveBeenCalledWith("/v1/classes/successor/class1");
			expect(result).toEqual(proposal);
		});

		it("returns undefined when the request fails", async () => {
			axiosMock.get.mockRejectedValue(axiosErrorFactory.build());

			const { fetchSuccessorProposal } = useGroupClasses();
			const result = await fetchSuccessorProposal("class1");

			expect(result).toBeUndefined();
		});
	});

	describe("createClass", () => {
		it("calls POST /v1/classes and returns result", async () => {
			const payload = { name: "a", gradeLevel: 5, year: "year1" };
			const createdData = { _id: "newClass", ...payload };
			axiosMock.post.mockResolvedValue({ data: createdData });

			const { createClass } = useGroupClasses();
			const { success, data } = await createClass(payload);

			expect(axiosMock.post).toHaveBeenCalledWith("/v1/classes", payload);
			expect(success).toBe(true);
			expect(data).toEqual(createdData);
		});

		it("sends predecessor and userIds when creating a successor", async () => {
			const payload = { name: "a", gradeLevel: 6, year: "year2", predecessor: "class1", userIds: ["s1"] };
			axiosMock.post.mockResolvedValue({ data: { _id: "newClass", ...payload } });

			const { createClass } = useGroupClasses();
			await createClass(payload);

			expect(axiosMock.post).toHaveBeenCalledWith("/v1/classes", payload);
		});
	});

	describe("updateClass", () => {
		it("calls PATCH /v1/classes/:id and returns result", async () => {
			const payload = { name: "b", gradeLevel: 6, teacherIds: ["t1"], userIds: ["s1", "s2"] };
			const updatedData = { _id: "class1", ...payload };
			axiosMock.patch.mockResolvedValue({ data: updatedData });

			const { updateClass } = useGroupClasses();
			const { success, data } = await updateClass("class1", payload);

			expect(axiosMock.patch).toHaveBeenCalledWith("/v1/classes/class1", payload);
			expect(success).toBe(true);
			expect(data).toEqual(updatedData);
		});
	});
});

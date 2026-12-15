import { Layouts } from "@/layouts/types";
import {
	checkFolderFeature,
	checkRegisterExternalPersonsFeature,
	checkRoomArchiveFeature,
	validateQueryParameters,
} from "@/router/guards";
import { boardCardLinkRedirect } from "@/router/guards/board-card-link-redirect";
import { createPermissionGuard } from "@/router/guards/permission.guard";
import { HttpStatusCode } from "@/types/enum/http-status-code.enum";
import { isEnum, isMongoId, isOfficialSchoolNumber, REGEX_ID, REGEX_INVITATION_TOKEN } from "@/utils/validation";
import { H5PContentParentType } from "@api-h5p";
import { Permission, ToolContextType } from "@api-server";
import { useAppStore } from "@data-app";
import { useEnvConfig } from "@data-env";
import { isDefined } from "@vueuse/core";
import { RouteLocationNormalized, RouteRecordRaw } from "vue-router";

export const routes: Readonly<RouteRecordRaw>[] = [
	{
		path: "/administration/ldap/activate",
		component: () => import("@/pages/administration/LDAPActivate.page.vue"),
		name: "administration-ldap-activate",
		beforeEnter: createPermissionGuard([Permission.ADMIN_VIEW, Permission.SCHOOL_EDIT]),
	},
	{
		path: "/administration/ldap/config",
		component: () => import("@/pages/administration/LDAPConfig.page.vue"),
		name: "administration-ldap-config",
		beforeEnter: createPermissionGuard([Permission.ADMIN_VIEW, Permission.SCHOOL_EDIT]),
	},
	{
		path: "/administration/migration",
		component: () => import("@/pages/administration/Migration.page.vue"),
		name: "administration-migration",
	},
	{
		path: "/administration/school-settings",
		component: () => import("@/pages/administration/SchoolSettings.page.vue"),
		name: "administration-school-settings",
		beforeEnter: createPermissionGuard([Permission.SCHOOL_EDIT]),
	},
	{
		path: "/administration/school-settings/tool-configuration",
		component: () => import("@/pages/administration/school-external-tool/SchoolExternalToolConfigurator.page.vue"),
		name: "administration-tool-config-overview",
		beforeEnter: createPermissionGuard([Permission.SCHOOL_TOOL_ADMIN]),
		children: [
			{
				path: ":configId",
				name: "administration-tool-config-edit",
				component: () => import("@/pages/administration/school-external-tool/SchoolExternalToolConfigurator.page.vue"),
			},
		],
		props: (to: RouteLocationNormalized) => ({
			configId: to.params.configId,
		}),
	},
	{
		path: "/administration/school-settings/provisioning-options",
		component: () => import("@/pages/administration/ProvisioningOptionsPage.vue"),
		name: "provivisioning-options-page",
		beforeEnter: createPermissionGuard([Permission.SCHOOL_SYSTEM_VIEW, Permission.SCHOOL_SYSTEM_EDIT]),
		props: (to: RouteLocationNormalized) => ({
			systemId: to.query.systemId,
		}),
	},
	{
		path: "/administration/students",
		component: () => import("@/pages/administration/StudentOverview.page.vue"),
		name: "administration-students",
		beforeEnter: createPermissionGuard([Permission.STUDENT_LIST]),
	},
	{
		path: "/administration/students/consent",
		component: () => import("@/pages/administration/StudentConsent.page.vue"),
		name: "administration-students-consent",
		beforeEnter: createPermissionGuard([Permission.STUDENT_EDIT, Permission.STUDENT_LIST]),
	},
	{
		path: "/administration/students/new",
		component: () => import("@/pages/administration/StudentCreate.page.vue"),
		name: "administration-students-new",
		beforeEnter: createPermissionGuard([Permission.STUDENT_CREATE]),
	},
	{
		path: "/administration/teachers",
		component: () => import("@/pages/administration/TeacherOverview.page.vue"),
		name: "administration-teachers",
		beforeEnter: createPermissionGuard([Permission.TEACHER_LIST]),
	},
	{
		path: "/administration/teachers/new",
		component: () => import("@/pages/administration/TeacherCreate.page.vue"),
		name: "administration-teachers-new",
		beforeEnter: createPermissionGuard([Permission.TEACHER_CREATE]),
	},
	{
		path: `/administration/rooms/manage`,
		component: async () => (await import("@page-room")).AdministrationRoomsPage,
		name: "administration-rooms-manage",
		beforeEnter: createPermissionGuard([Permission.SCHOOL_ADMINISTRATE_ROOMS]),
	},
	{
		path: `/administration/rooms/manage/:roomId(${REGEX_ID})`,
		component: async () => (await import("@page-room")).AdministrationRoomMembersPage,
		name: "administration-rooms-manage-members",
		beforeEnter: createPermissionGuard([Permission.SCHOOL_ADMINISTRATE_ROOMS]),
	},
	{
		path: "/administration/rooms/new",
		component: () => import("@/pages/administration/CoursesAdminOverview.page.vue"),
		name: "administration-rooms-new",
		beforeEnter: createPermissionGuard([Permission.COURSE_ADMINISTRATION]),
		props: (route: RouteLocationNormalized) => ({
			tab: route.query.tab,
		}),
	},
	{
		path: "/administration/groups/classes",
		component: () => import("@/pages/administration/ClassOverview.page.vue"),
		name: "administration-groups-classes",
		beforeEnter: createPermissionGuard([Permission.CLASS_LIST, Permission.GROUP_LIST]),
		props: (route: RouteLocationNormalized) => ({
			tab: route.query.tab,
		}),
	},
	{
		path: "/administration/classes/create",
		component: () => import("@/pages/administration/ClassCreate.page.vue"),
		name: "administration-classes-create",
		beforeEnter: createPermissionGuard([Permission.CLASS_CREATE]),
	},
	{
		path: `/administration/classes/:classId(${REGEX_ID})/edit`,
		component: () => import("@/pages/administration/ClassEdit.page.vue"),
		name: "administration-classes-edit",
		beforeEnter: createPermissionGuard([Permission.CLASS_EDIT]),
		props: (to: RouteLocationNormalized) => ({
			classId: to.params.classId,
		}),
	},
	{
		path: `/administration/classes/:classId(${REGEX_ID})/createSuccessor`,
		component: () => import("@/pages/administration/ClassCreateSuccessor.page.vue"),
		name: "administration-classes-create-successor",
		beforeEnter: createPermissionGuard([Permission.CLASS_CREATE]),
		props: (to: RouteLocationNormalized) => ({
			classId: to.params.classId,
		}),
	},
	{
		path: `/administration/classes/:classId(${REGEX_ID})/manage`,
		component: () => import("@/pages/administration/ClassManage.page.vue"),
		name: "administration-classes-manage",
		beforeEnter: createPermissionGuard([Permission.CLASS_EDIT]),
		props: (to: RouteLocationNormalized) => ({
			classId: to.params.classId,
		}),
	},
	{
		path: `/administration/groups/classes/:groupId(${REGEX_ID})`,
		name: "administration-groups-classes-members",
		component: async () => (await import("@page-class-members")).ClassMembersPage,
		beforeEnter: createPermissionGuard([Permission.GROUP_VIEW]),
		props: (to: RouteLocationNormalized) => ({
			groupId: to.params.groupId,
		}),
	},
	{
		path: "/account",
		component: () => import("@/pages/account/Account.page.vue"),
		name: "account",
	},
	{
		path: "/dashboard",
		component: () => import("@/pages/Dashboard.page.vue"),
		name: "dashboard",
	},
	{
		path: `/boards/:id(${REGEX_ID})`,
		component: async () => (await import("@page-board")).ColumnBoardPage,
		name: "boards-id",
		props: (route: RouteLocationNormalized) => ({
			boardId: route.params.id,
		}),
	},
	{
		path: `/boards/:boardId(${REGEX_ID})/cards/:cardId(${REGEX_ID})`,
		component: async () => (await import("@page-board")).ColumnBoardPage,
		name: "boards-card-detail",
		props: (route: RouteLocationNormalized) => ({
			boardId: route.params.boardId,
		}),
	},
	{
		// Redirects URLs where '#' was percent-encoded as '%23' to the correct hash-fragment URL.
		path: `/boards/:cardLink(${REGEX_ID}%23card[^/]+)`,
		redirect: boardCardLinkRedirect,
		name: "board-card-link",
	},
	{
		path: `/collabora/:id(${REGEX_ID})`,
		component: async () => (await import("@page-collabora")).CollaboraPage,
		name: "collabora",
		props: (route: RouteLocationNormalized) => ({
			fileRecordId: route.params.id,
			edit: route.query.edit,
		}),
		meta: {
			layout: Layouts.BORDERLESS,
		},
	},
	{
		path: "/error",
		component: () => import("@/pages/Error.page.vue"),
		name: "error",
		meta: {
			isPublic: true,
		},
	},
	{
		path: `/folder/:id(${REGEX_ID})`,
		component: async () => (await import("@page-folder")).FolderPage,
		beforeEnter: [checkFolderFeature],
		name: "folder-id",
		props: (route: RouteLocationNormalized) => ({
			folderId: route.params.id,
		}),
	},
	{
		path: `/folder/:id(${REGEX_ID})/trash`,
		component: async () => (await import("@page-folder")).FolderTrashPage,
		beforeEnter: [checkFolderFeature],
		name: "folder-trash",
		props: (route: RouteLocationNormalized) => ({
			folderId: route.params.id,
		}),
	},
	{
		path: `/h5p/player/:contentId(${REGEX_ID})`,
		component: () => import("@/pages/h5p/H5PPlayer.page.vue"),
		name: "h5pPlayer",
		beforeEnter: validateQueryParameters({
			parentType: isEnum(H5PContentParentType),
		}),
		props: (to: RouteLocationNormalized) => ({
			parentType: to.query.parentType,
			contentId: to.params.contentId,
		}),
		meta: {
			layout: Layouts.BORDERLESS,
		},
	},
	{
		path: `/h5p/editor/:contentId(${REGEX_ID})?`,
		component: () => import("@/pages/h5p/H5PEditor.page.vue"),
		name: "h5pEditor",
		beforeEnter: validateQueryParameters({
			parentType: isEnum(H5PContentParentType),
			parentId: isMongoId,
		}),
		props: (to: RouteLocationNormalized) => ({
			parentId: to.query.parentId,
			parentType: to.query.parentType,
			contentId: to.params.contentId || undefined,
		}),
		meta: {
			layout: Layouts.BORDERLESS,
		},
	},
	{
		path: "/imprint",
		component: () => import("@/pages/Imprint.page.vue"),
		name: "imprint",
		meta: {
			isPublic: true,
		},
	},
	{
		path: "/migration",
		component: () => import("@/pages/user-login-migration/UserLoginMigrationConsent.page.vue"),
		name: "user-login-migration-consent",
		meta: {
			layout: Layouts.LOGGED_OUT,
		},
	},
	{
		path: "/migration/error",
		component: () => import("@/pages/user-login-migration/UserLoginMigrationError.page.vue"),
		name: "user-login-migration-error",
		beforeEnter: validateQueryParameters({
			sourceSchoolNumber: (value: unknown) => !isDefined(value) || isOfficialSchoolNumber(value),
			targetSchoolNumber: (value: unknown) => !isDefined(value) || isOfficialSchoolNumber(value),
		}),
		props: (to: RouteLocationNormalized) => ({
			sourceSchoolNumber: to.query.sourceSchoolNumber,
			targetSchoolNumber: to.query.targetSchoolNumber,
			multipleUsersFound: to.query.multipleUsersFound,
		}),
		meta: {
			isPublic: true,
			layout: Layouts.LOGGED_OUT,
		},
	},
	{
		path: "/licenses",
		component: async () => await import("@/pages/LicenseList.page.vue"),
		name: "licenses",
		meta: {
			isPublic: true,
		},
	},
	{
		path: `/media-shelf`,
		component: async () => (await import("@page-media-shelf")).MediaShelfPage,
		name: "media-shelf",
	},
	{
		path: `/media-shelf/fwu-media`,
		component: async () => (await import("@page-fwu-media")).FwuMedia,
		name: "fwu-media",
		beforeEnter() {
			if (useEnvConfig().value.FEATURE_FWU_CONTENT_ENABLED) {
				return true;
			}
			useAppStore().handleApplicationError(HttpStatusCode.NotFound);
			return false;
		},
	},
	{
		path: "/migration/success",
		component: () => import("@/pages/user-login-migration/UserLoginMigrationSuccess.page.vue"),
		name: "user-login-migration-success",
		beforeEnter: validateQueryParameters({
			targetSystem: isMongoId,
		}),
		props: (to: RouteLocationNormalized) => ({
			targetSystemId: to.query.targetSystem,
		}),
		meta: {
			isPublic: true,
			layout: Layouts.LOGGED_OUT,
		},
	},
	{
		path: "/news",
		component: async () => (await import("@page-news")).NewsOverviewPage,
		name: "news-list",
	},
	{
		path: "/news/new",
		component: async () => (await import("@page-news")).NewsCreatePage,
		name: "news-new",
		beforeEnter: createPermissionGuard([Permission.NEWS_CREATE]),
	},
	{
		path: `/news/:id(${REGEX_ID})`,
		component: async () => (await import("@page-news")).NewsDetailsPage,
		name: "news-details",
	},
	{
		path: `/news/:id(${REGEX_ID})/edit`,
		component: async () => (await import("@page-news")).NewsEditPage,
		name: "news-id-edit",
		beforeEnter: createPermissionGuard([Permission.NEWS_EDIT]),
	},
	{
		path: "/registration-external-members",
		component: () => import("@/pages/registration-external-members/RegistrationExternalMembers.page.vue"),
		name: "registration-external-members",
		beforeEnter: checkRegisterExternalPersonsFeature,
		meta: {
			isPublic: true,
			layout: Layouts.REGISTRATION,
		},
	},
	{
		path: `/rooms`,
		component: async () => (await import("@page-room")).RoomsPage,
		name: "rooms",
	},
	{
		path: `/rooms/new`,
		component: async () => (await import("@page-room")).RoomCreatePage,
		beforeEnter: [createPermissionGuard([Permission.SCHOOL_CREATE_ROOM])],
		name: "rooms-new",
	},
	{
		path: `/rooms/archive`,
		component: async () => (await import("@page-room")).RoomsArchivePage,
		beforeEnter: checkRoomArchiveFeature,
		name: "rooms-archive",
	},
	{
		path: `/rooms/:id(${REGEX_ID})`,
		component: async () => (await import("@page-room")).RoomDetailsSwitchPage,
		name: "room-details",
	},
	{
		path: `/rooms/:id(${REGEX_ID})/edit`,
		component: async () => (await import("@page-room")).RoomEditPage,
		name: "room-edit",
	},
	{
		path: `/rooms/:id(${REGEX_ID})/members`,
		component: async () => (await import("@page-room")).RoomMembersPage,
		name: "room-members",
		props: (route: RouteLocationNormalized) => ({
			tab: route.query.tab,
		}),
	},
	{
		path: "/rooms/courses-list",
		component: () => import("@/pages/course-rooms/CourseRoomList.page.vue"),
		name: "course-room-list",
	},
	{
		path: "/rooms-overview",
		redirect: { name: "course-room-overview" },
		name: "rooms-overview",
	},
	{
		path: "/rooms/courses-overview",
		component: () => import("@/pages/course-rooms/CourseRoomOverview.page.vue"),
		name: "course-room-overview",
	},
	{
		path: `/rooms/:id(${REGEX_ID})/board`,
		redirect: { name: "boards-id" },
		name: "rooms-board",
	},
	{
		path: `/rooms/invitation-link/:id(${REGEX_ID}|${REGEX_INVITATION_TOKEN})`,
		component: async () => (await import("@page-room")).RoomInvitationLinkStatusPage,
		name: "rooms-invitation-link-id",
		props: (route: RouteLocationNormalized) => ({
			invitationLinkId: route.params.id,
		}),
	},
	{
		path: "/system/security",
		component: () => import("@/pages/Security.page.vue"),
		meta: {
			isPublic: true,
		},
	},
	{
		path: "/tasks",
		component: () => import("@/pages/tasks/TaskOverview.page.vue"),
		name: "tasks",
	},
	{
		path: `/tools/context/tool-configuration`,
		component: () => import("@/pages/context-external-tool/CourseContextExternalToolConfigurator.page.vue"),
		name: "context-external-tool-configuration",
		beforeEnter: [
			createPermissionGuard([Permission.CONTEXT_TOOL_ADMIN]),
			validateQueryParameters({
				contextId: isMongoId,
				contextType: isEnum(ToolContextType),
			}),
		],
		children: [
			{
				path: ":configId",
				name: "context-external-tool-configuration-edit",
				component: () => import("@/pages/context-external-tool/CourseContextExternalToolConfigurator.page.vue"),
			},
		],
		props: (to: RouteLocationNormalized) => ({
			contextId: to.query.contextId,
			contextType: to.query.contextType,
			configId: to.params.configId,
		}),
	},
	{
		path: "/help",
		component: async () => (await import("@page-help")).HelpCenterPage,
		name: "help",
		meta: { isPublic: true, fullWidth: true },
		// frühere Such-Links (/help?q=…) zeigen jetzt auf die Suchseite
		beforeEnter: (to: RouteLocationNormalized) =>
			typeof to.query.q === "string" ? { path: "/help/search", query: to.query } : true,
	},
	{
		path: "/help/search",
		component: async () => (await import("@page-help")).HelpSearchPage,
		name: "help-search",
		meta: { isPublic: true, fullWidth: true },
	},
	{
		path: "/help/first-steps",
		component: async () => (await import("@page-help")).HelpTopicPage,
		name: "help-first-steps",
		props: () => ({ topicId: "einstieg" }),
		meta: { isPublic: true, fullWidth: true },
	},
	{
		path: "/help/topics/:topicId",
		component: async () => (await import("@page-help")).HelpTopicPage,
		name: "help-topic",
		props: (to: RouteLocationNormalized) => ({ topicId: to.params.topicId }),
		meta: { isPublic: true, fullWidth: true },
	},
	{
		// frühere Artikelliste des alten Clients
		path: "/help/articles",
		redirect: "/help",
	},
	{
		path: "/help/articles/:unitId",
		component: async () => (await import("@page-help")).HelpUnitPage,
		name: "help-article",
		props: (to: RouteLocationNormalized) => ({ unitId: to.params.unitId }),
		meta: { isPublic: true, fullWidth: true },
	},
	{
		// Kontakt-Assistent; die Seite ist öffentlich, Senden verlangt eine Anmeldung
		path: "/help/contact",
		component: async () => (await import("@page-help")).HelpContactPage,
		name: "help-contact",
		meta: { isPublic: true, fullWidth: true },
	},
	{
		path: "/help/guides/:guideId",
		component: async () => (await import("@page-help")).HelpGuidePage,
		name: "help-guide",
		props: (to: RouteLocationNormalized) => ({ guideId: to.params.guideId }),
		meta: { isPublic: true, fullWidth: true },
	},
	{
		path: "/",
		component: () => import("@/pages/Home.page.vue"),
		name: "home",
	},
	{
		path: "/:pathMatch(.*)*",
		name: "not-found",
		component: () => import("@/pages/Error.page.vue"),
		beforeEnter: () => {
			useAppStore().handleApplicationError(HttpStatusCode.NotFound);
			return true;
		},
	},
];

import { useBoardStore } from "../Board.store";
import { useCardStore } from "../Card.store";
import { useConnectionErrorHandling } from "./socket-error-handler";
import { Action } from "@/types/board/ActionFactory";
import { $axios } from "@/utils/api";
import { BoardApiFactory } from "@api-server";
import { notifyError, notifySuccess } from "@data-app";
import { useEnvConfig } from "@data-env";
import { logger } from "@util-logger";
import { useEventListener } from "@vueuse/core";
import { useTimeoutFn } from "@vueuse/shared";
import { io, type Socket } from "socket.io-client";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

const dispatchHandlers: Array<(action: Action) => void> = [];
let isInitialConnection = true;
let instance: Socket | null = null;
let timeoutFn: ReturnType<typeof useTimeoutFn>;
const connected = ref(false);

// A single-use ticket authenticates the socket, so it also works when the board collaboration
// service runs on a different host than the api, where the jwt cookie is not sent.
const fetchConnectionTicket = async (): Promise<string | undefined> => {
	try {
		const boardApi = BoardApiFactory(undefined, "/v3", $axios);
		const response = await boardApi.boardCollaborationTicketControllerCreateTicket();
		return response.data.ticket;
	} catch (error) {
		logger.error("Failed to fetch board collaboration ticket", error);
		return undefined;
	}
};

export const resetSocketStateForTesting = () => {
	instance = null;
	dispatchHandlers.length = 0;
	isInitialConnection = true;
	connected.value = false;
};

export const useSocketConnection = (dispatch: (action: Action) => void) => {
	dispatchHandlers.push(dispatch);
	const boardStore = useBoardStore();
	const cardStore = useCardStore();
	const { t } = useI18n();
	let cancelSocketReconnectionFn = (): void => undefined;

	const getConnectedSocket = () => {
		if (instance === null) {
			instance = io(useEnvConfig().value.BOARD_COLLABORATION_URI, {
				path: "/board-collaboration",
				reconnection: true,
				reconnectionAttempts: 10,
				withCredentials: true,
				closeOnBeforeunload: true,
				// Called on every (re)connect, so each attempt uses a fresh ticket.
				auth: (callback) => {
					void fetchConnectionTicket().then((ticket) => callback(ticket ? { ticket } : {}));
				},
			});

			instance.onAny((event, payload) => {
				dispatchHandlers.forEach((handler) => handler({ type: event, payload }));
			});

			instance.on("connect", async function () {
				connected.value = true;
				logger.log("connected");
				if (isInitialConnection) return;
				if (timeoutFn.isPending?.value) {
					timeoutFn.stop();
					return;
				}
				notifySuccess(t("common.notification.connection.restored"));
				if (!(boardStore.board && cardStore.cards)) return;
				await boardStore.reloadBoard();
				await cardStore.fetchCardRequest({
					cardIds: Object.keys(cardStore.cards),
				});
			});

			instance.on("disconnect", (reason, details) => {
				connected.value = false;
				logger.log("disconnected");
				logger.log(reason, details);
				isInitialConnection = false;
				timeoutFn = useTimeoutFn(() => {
					notifyError(t("error.4500"));
				}, 1000);
			});

			const { getState, cancelSocketReconnection: cancelReconnection } = useConnectionErrorHandling(instance);
			cancelSocketReconnectionFn = cancelReconnection;

			logger.log("Connection state:", getState.value);
		}

		connected.value = instance?.connected ?? false;
		if (instance?.connected === false) {
			instance.connect();
		}

		return instance;
	};

	useEventListener(document, "visibilitychange", () => {
		if (document.visibilityState === "visible" && instance !== null) {
			// tab got visible again, ensure socket is connected and up to date
			getConnectedSocket();
		}
	});

	const emitOnSocket = (action: string, data: unknown) => {
		const socket = getConnectedSocket();
		socket?.emit(action, data);
	};

	const emitWithAck = (action: string, data: unknown) => {
		const socket = getConnectedSocket();
		return socket?.timeout(30000).emitWithAck(action, data);
	};

	const cancelSocketReconnection = () => {
		cancelSocketReconnectionFn();
	};

	const disconnectSocket = () => {
		if (instance?.connected) {
			instance.disconnect();
		}
		instance?.close();
		instance = null;
		isInitialConnection = true;
		if (timeoutFn?.isPending.value) timeoutFn.stop();
	};

	return {
		cancelSocketReconnection,
		getConnectedSocket,
		emitOnSocket,
		emitWithAck,
		disconnectSocket,
		connected,
	};
};

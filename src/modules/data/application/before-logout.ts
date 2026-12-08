/** How long a logout waits for work registered with onBeforeLogout. */
export const BEFORE_LOGOUT_TIMEOUT_MS = 3000;

/** Returns a promise when it has work to finish, undefined otherwise. */
type BeforeLogoutTask = () => Promise<unknown> | undefined;

const tasks = new Set<BeforeLogoutTask>();

/**
 * Registers work that has to complete while the session is still valid, e.g. requests delayed for an undo.
 * Returns a function that removes the task again.
 */
export const onBeforeLogout = (task: BeforeLogoutTask) => {
	tasks.add(task);
	return () => tasks.delete(task);
};

/** Runs the registered tasks; resolves when they are done or after BEFORE_LOGOUT_TIMEOUT_MS, undefined if none had work. */
export const runBeforeLogoutTasks = (): Promise<void> | undefined => {
	const running = [...tasks].flatMap((task) => task() ?? []);
	if (running.length === 0) return undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	return Promise.race([
		Promise.allSettled(running),
		new Promise<void>((resolve) => (timer = setTimeout(resolve, BEFORE_LOGOUT_TIMEOUT_MS))),
	]).then(() => clearTimeout(timer));
};

import { Link, usePage } from "@inertiajs/react";
import { useEffect, useRef, useState } from "react";

const TOAST_DURATION_MS = 5000;
const EXIT_ANIMATION_MS = 250;

export default function NotificationToast() {
    const { auth } = usePage().props;
    const [toasts, setToasts] = useState([]);
    const timersRef = useRef(new Map());
    const removeTimersRef = useRef(new Map());

    const isTechSpec = Boolean(
        auth?.user?.roles?.some((role) => role.name === "Tech Spec"),
    );

    const dismissToast = (id) => {
        const autoTimer = timersRef.current.get(id);
        if (autoTimer) {
            clearTimeout(autoTimer);
            timersRef.current.delete(id);
        }

        setToasts((prev) =>
            prev.map((item) =>
                item.id === id ? { ...item, closing: true } : item,
            ),
        );

        if (removeTimersRef.current.has(id)) return;

        const removeTimer = setTimeout(() => {
            removeTimersRef.current.delete(id);
            setToasts((prev) => prev.filter((item) => item.id !== id));
        }, EXIT_ANIMATION_MS);

        removeTimersRef.current.set(id, removeTimer);
    };

    useEffect(() => {
        if (!isTechSpec || !window.Echo) return;

        const channel = window.Echo.channel("dashboard-users");

        const handleApprovalUpdated = (payload = {}) => {
            if (payload.type && payload.type !== "new_user_request") {
                return;
            }

            const id =
                payload.notification_id ??
                `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

            const newToast = {
                id,
                message: payload.message ?? "Ada permintaan akun baru.",
                name: payload.name ?? "User baru",
                role: payload.role ?? "-",
                closing: false,
            };

            setToasts((prev) => [...prev.slice(-3), newToast]);

            const timer = setTimeout(() => {
                dismissToast(id);
            }, TOAST_DURATION_MS);

            timersRef.current.set(id, timer);
        };

        channel.listen(".approval.updated", handleApprovalUpdated);

        return () => {
            channel.stopListening(".approval.updated", handleApprovalUpdated);
        };
    }, [isTechSpec]);

    useEffect(() => {
        return () => {
            timersRef.current.forEach((timer) => clearTimeout(timer));
            removeTimersRef.current.forEach((timer) => clearTimeout(timer));
            timersRef.current.clear();
            removeTimersRef.current.clear();
        };
    }, []);

    if (!isTechSpec || toasts.length === 0) {
        return null;
    }

    return (
        <div
            className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 overflow-x-clip"
            aria-live="polite"
            aria-atomic="false"
        >
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    role="status"
                    className={`pointer-events-auto rounded-lg border border-gray-200 bg-white p-4 text-gray-800 shadow-xl dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 ${
                        toast.closing ? "toast-slide-out" : "toast-slide-in"
                    }`}
                >
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1 text-sm">
                            <p className="font-semibold">New User Request</p>
                            <p className="mt-0.5 text-gray-700 dark:text-gray-200">
                                {toast.message}
                            </p>
                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                {toast.name} — {toast.role}
                            </p>
                            <div className="mt-2">
                                <Link
                                    href={route("request-new-users.list")}
                                    onClick={() => dismissToast(toast.id)}
                                    className="text-xs font-medium text-blue-600 underline dark:text-blue-400"
                                >
                                    Review requests
                                </Link>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => dismissToast(toast.id)}
                            aria-label="Close notification"
                            className="rounded px-1.5 py-0.5 text-sm font-bold text-gray-500 hover:bg-gray-100 hover:text-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            ))}
        </div>
    );
}

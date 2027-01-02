import { Link, router, usePage } from "@inertiajs/react";
import { useEffect, useRef, useState } from "react";

export default function NotificationMenu() {
    const {
        auth,
        newUserRequestNotifications = [],
        newUserRequestNotificationsCount = 0,
    } = usePage().props;
    const [open, setOpen] = useState(false);
    const menuRef = useRef(null);

    const isTechSpec = auth.user?.roles?.some(
        (role) => role.name === "Tech Spec",
    );

    useEffect(() => {
        if (!isTechSpec || !window.Echo) return;

        const channel = window.Echo.channel("dashboard-users");
        const handler = (event) => {
            if (event?.type === "new_user_request") {
                router.reload({
                    only: [
                        "newUserRequestNotifications",
                        "newUserRequestNotificationsCount",
                    ],
                });
            }
        };

        channel.listen(".approval.updated", handler);

        return () => {
            channel.stopListening(".approval.updated", handler);
        };
    }, [isTechSpec]);

    useEffect(() => {
        if (!open) return;

        const handleOutsideClick = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setOpen(false);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleKeyDown);

        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    if (!isTechSpec) {
        return null;
    }

    return (
        <div ref={menuRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className="relative px-2"
                aria-label="Notifications"
                aria-expanded={open}
            >
                🔔
                {newUserRequestNotificationsCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
                        {newUserRequestNotificationsCount}
                    </span>
                )}
            </button>

            {open && (
                <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] rounded-md border border-gray-200 bg-white p-3 text-gray-800 shadow-lg dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100">
                    <h2 className="mb-2 font-semibold">Notifications</h2>

                    {newUserRequestNotifications.length === 0 ? (
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                            No unread notifications.
                        </p>
                    ) : (
                        <ul className="space-y-3">
                            {newUserRequestNotifications.map((notification) => (
                                <li
                                    key={notification.id}
                                    className="border-t border-gray-200 pt-2 text-sm dark:border-gray-700"
                                >
                                    <p>{notification.data.message}</p>
                                    <p className="mt-1 text-gray-600 dark:text-gray-300">
                                        {notification.data.name} —{" "}
                                        {notification.data.role}
                                    </p>
                                    <div className="mt-2 flex justify-between">
                                        <Link
                                            href={route("notifications.read", {
                                                notification: notification.id,
                                                redirect:
                                                    "request-new-users.list",
                                            })}
                                            method="patch"
                                            as="button"
                                            onClick={() => setOpen(false)}
                                            className="text-blue-600 underline dark:text-blue-400"
                                        >
                                            Review requests
                                        </Link>
                                        <Link
                                            href={route(
                                                "notifications.read",
                                                notification.id,
                                            )}
                                            method="patch"
                                            as="button"
                                            preserveScroll
                                            className="text-gray-600 underline dark:text-gray-300"
                                        >
                                            Mark read
                                        </Link>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}

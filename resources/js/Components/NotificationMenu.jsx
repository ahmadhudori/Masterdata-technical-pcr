import Dropdown from "./Dropdown";
import { Link, router, usePage } from "@inertiajs/react";
import { useEffect } from "react";

export default function NotificationMenu() {
    const {
        auth,
        newUserRequestNotifications = [],
        newUserRequestNotificationsCount = 0,
    } = usePage().props;

    useEffect(() => {
        if (!window.Echo) return;

        const channel = window.Echo.channel("dashboard-users");
        const refreshNotifications = () => {
            router.reload({
                only: [
                    "newUserRequestNotifications",
                    "newUserRequestNotificationsCount",
                ],
                preserveScroll: true,
                preserveState: true,
            });
        };

        channel.listen(".approval.updated", refreshNotifications);

        return () => {
            channel.stopListening(".approval.updated", refreshNotifications);
        };
    }, []);

    if (!auth.user?.roles?.some((role) => role.name === "Tech Spec")) {
        return null;
    }

    return (
        <div className="relative">
            <Dropdown>
                <Dropdown.Trigger>
                    <button
                        type="button"
                        className="relative px-2"
                        aria-label="Notifications"
                    >
                        🔔
                        {newUserRequestNotificationsCount > 0 && (
                            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-bold text-white">
                                {newUserRequestNotificationsCount}
                            </span>
                        )}
                    </button>
                </Dropdown.Trigger>

                <Dropdown.Content align="right" width="80">
                    <div className="w-80 max-w-[90vw] p-3 text-gray-800 dark:text-gray-100">
                        <h2 className="mb-2 font-semibold">Notifications</h2>

                        {newUserRequestNotifications.length === 0 ? (
                            <p className="text-sm text-gray-500 dark:text-gray-400">
                                No unread notifications.
                            </p>
                        ) : (
                            <ul className="space-y-3">
                                {newUserRequestNotifications.map(
                                    (notification) => (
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
                                                    href={route(
                                                        "notifications.read",
                                                        {
                                                            notification:
                                                                notification.id,
                                                            redirect:
                                                                "request-new-users.list",
                                                        },
                                                    )}
                                                    method="patch"
                                                    as="button"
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
                                    ),
                                )}
                            </ul>
                        )}
                    </div>
                </Dropdown.Content>
            </Dropdown>
        </div>
    );
}

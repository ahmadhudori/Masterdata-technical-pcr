import { useState } from "react";
import useTheme from "@/Hooks/UseTheme";
import Sidebar from "@/Components/Sidebar";
import Dropdown from "@/Components/Dropdown";
import NotificationMenu from "@/Components/NotificationMenu";
import NotificationToast from "@/Components/NotificationToast";

export default function DashboardLayout({ children }) {
    const [open, setOpen] = useState(true);
    const { theme, setTheme } = useTheme();

    return (
        <div className="flex h-screen overflow-hidden bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200 print:block print:h-auto print:overflow-visible print:bg-white print:text-black">
            {/* Sidebar */}
            <div className="flex shrink-0 print:hidden">
                <Sidebar open={open} />
            </div>

            {/* Main */}
            <div className="flex-1 flex flex-col min-w-0 print:block">
                {/* Topbar */}
                <header className="flex justify-between items-center p-4 bg-blue-500 dark:bg-gray-800 shadow print:hidden">
                    <button onClick={() => setOpen(!open)}>☰</button>

                    {/* Theme Switcher */}
                    <div className="flex items-center space-x-2">
                        <NotificationMenu />
                        <button
                            onClick={() => setTheme("light")}
                            className="px-2 text-md"
                        >
                            ☀️
                        </button>
                        <button
                            onClick={() => setTheme("dark")}
                            className="px-2"
                        >
                            🌙
                        </button>
                        <button
                            onClick={() => setTheme("system")}
                            className="px-2"
                        >
                            💻
                        </button>
                        <div className="inline-block relative">
                            <Dropdown>
                                <Dropdown.Trigger>
                                    <button>⚙️</button>
                                </Dropdown.Trigger>
                                <Dropdown.Content>
                                    <Dropdown.Link href={route("profile.edit")}>
                                        Profile
                                    </Dropdown.Link>
                                    <Dropdown.Link href="#">
                                        Settings
                                    </Dropdown.Link>
                                    <Dropdown.Link
                                        href={route("logout")}
                                        method="post"
                                        as="button"
                                    >
                                        Logout
                                    </Dropdown.Link>
                                </Dropdown.Content>
                            </Dropdown>
                        </div>
                    </div>
                </header>

                {/* Content */}
                <main className="flex-1 p-2 overflow-y-auto print:p-0 print:overflow-visible">
                    {children}
                </main>
            </div>
            <NotificationToast />
        </div>
    );
}

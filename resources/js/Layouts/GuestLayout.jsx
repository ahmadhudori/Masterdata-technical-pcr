import ApplicationLogo from "@/Components/ApplicationLogo";
import useTheme from "@/Hooks/UseTheme";
import { Link } from "@inertiajs/react";

export default function GuestLayout({ children }) {
    const { theme, setTheme } = useTheme();
    return (
        <>
            {/* Theme Switcher */}
            <div className="space-x-2 w-full absolute top-0 right-0 flex justify-end p-4">
                <button
                    onClick={() => setTheme("light")}
                    className="px-2 text-md"
                >
                    ☀️
                </button>
                <button onClick={() => setTheme("dark")} className="px-2">
                    🌙
                </button>
                <button onClick={() => setTheme("system")} className="px-2">
                    💻
                </button>
            </div>
            <div className="flex min-h-screen flex-col items-center bg-gray-100 pt-6 sm:justify-center sm:pt-0 dark:bg-gray-900">
                <div className="mt-6 w-full overflow-hidden bg-white px-6 py-4 shadow-md sm:max-w-md sm:rounded-lg dark:bg-gray-800">
                    {children}
                </div>
            </div>
        </>
    );
}

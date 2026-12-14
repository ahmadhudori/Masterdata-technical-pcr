import ApplicationLogo from "@/Components/ApplicationLogo";
import useTheme from "@/Hooks/UseTheme";
import { Link } from "@inertiajs/react";

export default function GuestLayout({ children }) {
    const { theme, setTheme } = useTheme();
    return (
        <>
            {/* Theme Switcher */}
            <div className="space-x-2 w-full absolute top-0 right-0 z-30 flex justify-start p-4">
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
            {/* <div className="grid grid-cols-2"> */}
            {/* left background */}
            {/* <div className="relative hidden">
                    <img src={`images/Baground1_Login.jpg`} alt="background1" className="w-full h-full object-cover" />
                </div> */}

            {/* right background */}
            {/* <div className="flex min-h-screen flex-col items-center bg-gray-100 pt-6 sm:justify-center sm:pt-0 dark:bg-gray-900">
                    <div className="mt-6 w-full overflow-hidden bg-white px-6 py-4 shadow-md sm:max-w-md sm:rounded-lg dark:bg-gray-800">
                        {children}
                    </div>
                </div>


            </div> */}
            <div className="grid h-screen overflow-hidden grid-cols-10">
                {/* Kolom Kiri: Gambar Background 1 */}
                <div className="relative col-span-10 h-full min-h-0 overflow-hidden lg:col-span-7 lg:block">
                    <img
                        src="/images/Baground1_Login.jpg"
                        alt="Background Login 1"
                        className="h-full w-full object-fill"
                    />
                </div>

                {/* Kolom Kanan: Background 2 di belakang Form Login */}
                <div className="relative flex h-full overflow-hidden flex-col items-center justify-center px-6 py-12 col-span-10 lg:col-span-3">
                    {/* Layer 1 (Belakang): Gambar Background 2 */}
                    <img
                        src="/images/Baground2_Login.jpg"
                        alt="Background Login 2"
                        className="absolute inset-0 z-0 h-full w-full object-fill"
                    />

                    {/* Layer 2 (Depan): Form Login / Children */}
                    <div className="relative z-10 w-full overflow-hidden rounded-lg bg-white/95 px-6 py-8 shadow-md backdrop-blur-sm sm:max-w-md dark:bg-opacity-10">
                        {children}
                    </div>
                </div>
            </div>
        </>
    );
}

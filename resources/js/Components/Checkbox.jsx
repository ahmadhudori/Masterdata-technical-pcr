export default function Checkbox({ className = "", ...props }) {
    const darkMode =
        "dark:hover:bg-black dark:focus:bg-black dark:text-white dark:bg-black dark:border-blue-700 dark:focus:ring-indigo-600 dark:focus:ring-offset-gray-800 ";
    const lightMode = "border-gray-300 bg-white  focus:ring-indigo-500";
    return (
        <input
            {...props}
            type="checkbox"
            className={`rounded ${darkMode} ${lightMode} checked:` + className}
        />
    );
}

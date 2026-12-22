import React from "react";
import Select from "react-select";

export default function Select2({
    options,
    onChange,
    placeholder,
    defaultOptions,
    isMulti,
}) {
    return (
        <Select
            options={options}
            onChange={onChange}
            unstyled
            styles={{
                menuPortal: (base) => ({
                    ...base,
                    zIndex: 9999,
                }),
                input: (baseStyles) => ({
                    ...baseStyles,
                    "input:focus": {
                        boxShadow: "none !important", // Melumpuhkan garis bayangan bawaan plugin form Tailwind
                    },
                }),
                // Tambahkan ini agar menu portal selalu berada di paling atas
                menuPortal: (base) => ({
                    ...base,
                    zIndex: 9999,
                }),
            }}
            classNames={{
                control: (state) =>
                    `border rounded-md shadow-sm transition-all duration-200
           ${
               state.isFocused
                   ? "border-indigo-500 ring-1 ring-indigo-500 dark:border-indigo-600 dark:ring-indigo-600"
                   : "border-gray-300 dark:border-gray-700"
           }
           bg-white dark:bg-gray-900 
           text-gray-900 dark:text-gray-300
           px-3 py-1`,

                input: () =>
                    `outline-none ring-0 focus:outline-none focus:ring-0
     [&_input]:focus:outline-none [&_input]:focus:ring-0
     dark:text-gray-300 m-0 p-0 bg-transparent`, // <-- Mematikan pseudo-element ::after
                placeholder: () => "text-gray-400 dark:text-gray-500 ",
                menu: () =>
                    `mt-1 z-50 border rounded-md shadow-lg overflow-hidden
           bg-white dark:bg-gray-900 
           border-gray-300 dark:border-gray-700`,

                option: (state) =>
                    `px-3 py-2 cursor-pointer transition-colors
				${
                    state.isSelected
                        ? "bg-indigo-500 text-white dark:bg-indigo-600"
                        : state.isFocused
                          ? "bg-indigo-50 dark:bg-gray-800 text-indigo-900 dark:text-gray-100"
                          : "text-gray-700 dark:text-gray-300"
                }`,
            }}
            defaultValue={defaultOptions || null} // Set nilai default
            classNamePrefix="select"
            placeholder={placeholder || "Pilih opsi..."}
            isMulti={isMulti || false} // Aktifkan fitur multiple select
            menuPortalTarget={document.body}
        />
    );
}

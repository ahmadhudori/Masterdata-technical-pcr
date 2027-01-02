import { useEffect, useState, useRef } from "react";
import Avatar from "@/Components/Avatar";

export default function PhotoInput({
    name,
    file,
    currentUrl,
    onChange,
    error,
}) {
    const [preview, setPreview] = useState(null);
    const inputRef = useRef(null);

    const clearPhoto = () => {
        onChange(null);
        inputRef.current.value = "";
    };

    useEffect(() => {
        if (!file) {
            setPreview(null);
            return;
        }

        const url = URL.createObjectURL(file);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [file]);

    return (
        <div>
            <label
                htmlFor="photo"
                className="block text-sm text-gray-700 dark:text-gray-300"
            >
                Photo (optional)
            </label>
            <div className="mt-1 flex items-center gap-3">
                <Avatar
                    name={name || "?"}
                    url={preview ?? currentUrl}
                    className="h-14 w-14"
                />
                <input
                    id="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="w-full text-sm text-gray-600 dark:text-gray-300"
                    ref={inputRef}
                    onChange={(e) => {
                        const selected = e.target.files[0] ?? null;
                        if (selected?.size > 5 * 1024 * 1024) {
                            alert("Ukuran foto maksimal 5 MB.");
                            e.target.value = "";
                            return;
                        }
                        onChange(selected);
                    }}
                />
            </div>
            {file && (
                <button
                    type="button"
                    onClick={clearPhoto}
                    className="mt-1 block text-xs text-red-500 underline"
                >
                    Cancel photo
                </button>
            )}
            <p className="mt-1 text-xs text-gray-500">
                JPG, PNG, or WebP. Max 5 MB.
            </p>
            {error && <div className="mt-1 text-xs text-red-500">{error}</div>}
        </div>
    );
}

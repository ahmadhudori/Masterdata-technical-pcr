export default function Avatar({ name, url, className = "h-10 w-10" }) {
    const base = `${className} shrink-0 rounded-full`;

    if (url) {
        return (
            <img src={url} alt={name} loading="lazy" className={`${base} object-cover`} />
        );
    }

    return (
        <span className={`${base} flex items-center justify-center bg-sky-100 font-semibold text-sky-700`}>
            {name?.charAt(0).toUpperCase()}
        </span>
    );
}

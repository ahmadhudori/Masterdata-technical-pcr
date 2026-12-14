export default function Container({ children }) {
    return (
        <div className="py-[5px]">
            <div className="mx-auto sm:px-6 lg:px-2">{children}</div>
        </div>
    );
}

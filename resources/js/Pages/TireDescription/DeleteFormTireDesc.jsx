import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Link, useForm, usePage } from "@inertiajs/react";
import Swal from "sweetalert2";

const fieldGroups = [
    [
        { key: "code", label: "CODE" },
        { key: "status", label: "STATUS" },
        {
            key: "machine",
            label: "MACHINE",
            type: "select",
            options: ["PCR S", "LTR S"],
        },
        {
            key: "type_machine",
            label: "TYPE MACHINE",
            type: "select",
            options: ["One Stage", "Two Stage"],
        },
        { key: "size", label: "SIZE" },
        { key: "pattern", label: "PATTERN" },
        { key: "load_index", label: "LOAD INDEX" },
        { key: "e_reg", label: "E REG" },
    ],
    [
        { key: "approval_number", label: "APPROVAL NUMBER" },
        { key: "mold_number", label: "MOLD NUMBER" },
        {
            key: "type_status",
            label: "TYPE STATUS",
            type: "select",
            options: ["Test", "Regular"],
        },
        {
            key: "size_status",
            label: "SIZE STATUS",
            type: "select",
            options: ["Active", "Inactive"],
        },
        {
            key: "type_drum",
            label: "TYPE DRUM",
            type: "select",
            options: ["Tebal", "Tipis"],
        },
        { key: "pic_spec", label: "PIC SPEC" },
        { key: "pic_konstruksi", label: "PIC KONSTRUKSI" },
        { key: "keterangan", label: "KETERANGAN", type: "textarea" },
    ],
];

export default function DeleteFormTireDesc({ tireDesc }) {
    const { auth } = usePage().props;
    const { delete: destroy, processing } = useForm();

    const handleDelete = () => {
        destroy(route("tire-description.destroy", tireDesc.id), {
            preserveScroll: true,
            onSuccess: () =>
                Swal.fire({
                    icon: "success",
                    title: "Berhasil dihapus",
                    text: "Data Tire Description telah dipindahkan ke riwayat delete.",
                    timer: 1600,
                    showConfirmButton: false,
                }),
        });
    };

    return (
        <DashboardLayout>
            <Container>
                <section className="flex h-[calc(100vh-7rem)] min-h-[520px] flex-col overflow-hidden rounded-lg border border-red-200 bg-white text-slate-800 shadow-sm">
                    <header className="shrink-0 border-b border-red-200 bg-gradient-to-r from-rose-800 via-red-700 to-orange-700 px-6 py-4 text-white">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-200">
                                    MasterSpec
                                </p>
                                <h1 className="mt-1 text-2xl font-bold">
                                    Delete Tire Description
                                </h1>
                                <p className="mt-1 text-sm text-red-100">
                                    Apakah Anda yakin akan menghapus data ini?
                                </p>
                            </div>
                            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium">
                                {auth?.user?.roles?.[0]?.name ?? "Tech Spec"}
                            </span>
                        </div>
                    </header>

                    <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
                        <div className="mb-5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                            Data akan disimpan terlebih dahulu ke riwayat
                            penghapusan sebelum dihapus dari data aktif.
                        </div>
                        <div className="grid gap-8 xl:grid-cols-2 xl:gap-x-10">
                            {fieldGroups.map((group, groupIndex) => (
                                <div key={groupIndex} className="space-y-5">
                                    {group.map((field) => (
                                        <div key={field.key}>
                                            <label
                                                htmlFor={field.key}
                                                className="mb-1.5 block text-sm font-semibold text-slate-700"
                                            >
                                                {field.label}
                                            </label>
                                            {field.type === "select" ? (
                                                <select
                                                    id={field.key}
                                                    value={
                                                        tireDesc?.[field.key] ??
                                                        ""
                                                    }
                                                    disabled
                                                    className="w-full rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100"
                                                >
                                                    <option value="">-</option>
                                                    {field.options.map(
                                                        (option) => (
                                                            <option
                                                                key={option}
                                                                value={option}
                                                            >
                                                                {option}
                                                            </option>
                                                        ),
                                                    )}
                                                </select>
                                            ) : field.type === "textarea" ? (
                                                <textarea
                                                    id={field.key}
                                                    rows="3"
                                                    value={
                                                        tireDesc?.[field.key] ??
                                                        ""
                                                    }
                                                    readOnly
                                                    disabled
                                                    className="w-full resize-none rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100"
                                                />
                                            ) : (
                                                <input
                                                    id={field.key}
                                                    type="text"
                                                    value={
                                                        tireDesc?.[field.key] ??
                                                        ""
                                                    }
                                                    readOnly
                                                    disabled
                                                    className="w-full rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100"
                                                />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>

                    <footer className="flex shrink-0 flex-col-reverse gap-3 border-t border-red-100 bg-red-50 px-6 py-4 sm:flex-row sm:justify-end">
                        <Link
                            href={route("tire-description.index")}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-100"
                        >
                            <i className="fa-solid fa-xmark mr-2" /> Batal
                        </Link>
                        <button
                            type="button"
                            onClick={handleDelete}
                            disabled={processing}
                            className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <i
                                className={`mr-2 fa-solid ${processing ? "fa-spinner fa-spin" : "fa-trash-can"}`}
                            />
                            {processing ? "Menghapus..." : "OK, Hapus Data"}
                        </button>
                    </footer>
                </section>
            </Container>
        </DashboardLayout>
    );
}

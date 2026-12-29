import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Link, useForm, usePage } from "@inertiajs/react";
import Swal from "sweetalert2";

const fieldGroups = [
    [
        { key: "code", label: "CODE" },
        { key: "status", label: "STATUS" },
        { key: "machine", label: "MACHINE" },
        { key: "type_machine", label: "TYPE MACHINE" },
        { key: "size", label: "SIZE" },
        { key: "pattern", label: "PATTERN" },
        { key: "load_index", label: "LOAD INDEX" },
        { key: "e_reg", label: "E REG" },
    ],
    [
        { key: "approval_number", label: "APPROVAL NUMBER" },
        { key: "mold_number", label: "MOLD NUMBER" },
        { key: "type_status", label: "TYPE STATUS" },
        { key: "size_status", label: "SIZE STATUS" },
        { key: "type_drum", label: "TYPE DRUM" },
        { key: "pic_spec", label: "PIC SPEC" },
        { key: "pic_konstruksi", label: "PIC KONSTRUKSI" },
        { key: "keterangan", label: "KETERANGAN", type: "textarea" },
    ],
];

export default function DeleteFormTireDesc({ tireDesc }) {
    const { auth } = usePage().props;
    const { delete: destroy, processing } = useForm();

    const submit = async (event) => {
        event.preventDefault();

        const confirmRes = await Swal.fire({
            title: "Yakin ingin menghapus?",
            html: `Data <b>${tireDesc?.code} (${tireDesc?.status})</b> akan dihapus permanen.`,
            icon: "warning",
            showCancelButton: true,
            confirmButtonColor: "#dc2626",
            confirmButtonText: "Ya, Hapus Permanen",
            cancelButtonText: "Batal",
        });

        if (!confirmRes.isConfirmed) return;

        destroy(route("tire-description.destroy", tireDesc.id), {
            preserveScroll: true,
            onSuccess: () =>
                Swal.fire({
                    icon: "success",
                    title: "Berhasil dihapus",
                    text: "Data Tire Description telah dihapus dari database.",
                    timer: 1400,
                    showConfirmButton: false,
                }),
            onError: () =>
                Swal.fire({
                    icon: "error",
                    title: "Gagal menghapus",
                    text: "Terjadi kesalahan saat menghapus data.",
                }),
        });
    };

    return (
        <DashboardLayout>
            <Container>
                <section className="flex h-[calc(100vh-7rem)] min-h-[520px] flex-col overflow-hidden rounded-lg border border-red-200 bg-white text-slate-800 shadow-sm">
                    <header className="shrink-0 border-b border-red-800 bg-gradient-to-r from-red-900 via-red-800 to-slate-800 px-6 py-4 text-white">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-red-200">
                                    MasterSpec
                                </p>
                                <h1 className="mt-1 text-2xl font-bold">
                                    Delete Tire Description
                                </h1>
                                <p className="mt-1 text-sm text-red-100">
                                    Periksa kembali data di bawah ini sebelum
                                    menghapusnya secara permanen.
                                </p>
                            </div>
                            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium">
                                {auth?.user?.roles?.[0]?.name ?? "Tech Spec"}
                            </span>
                        </div>
                    </header>

                    <form
                        onSubmit={submit}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
                            <div className="mb-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                                <i className="fa-solid fa-triangle-exclamation mr-2" />
                                Tindakan ini tidak dapat dibatalkan. Data yang
                                dihapus tidak dapat dikembalikan.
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
                                                {field.type === "textarea" ? (
                                                    <textarea
                                                        id={field.key}
                                                        rows="3"
                                                        value={
                                                            tireDesc?.[
                                                                field.key
                                                            ] ?? ""
                                                        }
                                                        disabled
                                                        className="w-full cursor-not-allowed rounded-lg border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-600 shadow-sm"
                                                    />
                                                ) : (
                                                    <input
                                                        id={field.key}
                                                        type="text"
                                                        value={
                                                            tireDesc?.[
                                                                field.key
                                                            ] ?? ""
                                                        }
                                                        disabled
                                                        className="w-full cursor-not-allowed rounded-lg border-slate-300 bg-slate-100 px-3 py-2.5 text-sm text-slate-600 shadow-sm"
                                                    />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <footer className="flex shrink-0 flex-col-reverse gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4 sm:flex-row sm:justify-end">
                            <Link
                                href={route("tire-description.index")}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-100"
                            >
                                <i className="fa-solid fa-arrow-left mr-2" />{" "}
                                Batal
                            </Link>
                            <button
                                type="submit"
                                disabled={processing}
                                className="inline-flex items-center justify-center rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <i
                                    className={`mr-2 fa-solid ${processing ? "fa-spinner fa-spin" : "fa-trash-can"}`}
                                />
                                {processing ? "Menghapus..." : "Hapus Data"}
                            </button>
                        </footer>
                    </form>
                </section>
            </Container>
        </DashboardLayout>
    );
}

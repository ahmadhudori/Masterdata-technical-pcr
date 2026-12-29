import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Link, useForm, usePage } from "@inertiajs/react";
import Swal from "sweetalert2";

const fieldGroups = [
    [
        {
            key: "code",
            label: "CODE",
            required: true,
            placeholder: "Masukkan code",
        },
        {
            key: "status",
            label: "STATUS",
            required: true,
            placeholder: "Contoh: TM1",
        },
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
            required: true,
            options: ["One Stage", "Two Stage"],
        },
        {
            key: "size",
            label: "SIZE",
            required: true,
            placeholder: "Masukkan size",
        },
        {
            key: "pattern",
            label: "PATTERN",
            required: true,
            placeholder: "Masukkan pattern",
        },
        {
            key: "load_index",
            label: "LOAD INDEX",
            required: true,
            placeholder: "Masukkan load index",
        },
        {
            key: "e_reg",
            label: "E REG",
            required: true,
            placeholder: "Masukkan E Reg",
        },
    ],
    [
        {
            key: "approval_number",
            label: "APPROVAL NUMBER",
            required: true,
            placeholder: "Masukkan approval number",
        },
        {
            key: "mold_number",
            label: "MOLD NUMBER",
            required: true,
            placeholder: "Masukkan mold number",
        },
        {
            key: "type_status",
            label: "TYPE STATUS",
            type: "select",
            required: true,
            options: ["Test", "Regular"],
        },
        {
            key: "size_status",
            label: "SIZE STATUS",
            type: "select",
            required: true,
            options: ["Active", "Inactive"],
        },
        {
            key: "type_drum",
            label: "TYPE DRUM",
            type: "select",
            options: ["Tebal", "Tipis"],
        },
        {
            key: "pic_spec",
            label: "PIC SPEC",
            required: true,
            placeholder: "Masukkan PIC spec",
        },
        {
            key: "pic_konstruksi",
            label: "PIC KONSTRUKSI",
            required: true,
            placeholder: "Masukkan PIC konstruksi",
        },
        {
            key: "keterangan",
            label: "KETERANGAN",
            type: "textarea",
            placeholder: "Tambahkan keterangan (opsional)",
        },
    ],
];

const initialData = Object.fromEntries(
    fieldGroups.flat().map(({ key }) => [key, ""]),
);

export default function AddFormTireDesc() {
    const { auth } = usePage().props;
    const { data, setData, post, processing, errors } = useForm({
        ...initialData,
        pic_spec: auth?.user?.name ?? "",
    });

    const handleChange = (key, value) => {
        if (key === "type_machine" && value !== "Two Stage") {
            setData((prev) => ({
                ...prev,
                type_machine: value,
                type_drum: "",
            }));
            return;
        }
        setData(key, value);
    };

    const submit = (event) => {
        event.preventDefault();

        if (!route().has("tire-description.store")) {
            Swal.fire({
                icon: "error",
                title: "Route tidak ditemukan",
                text: "Route 'tire-description.store' belum terdaftar di routes/web.php.",
            });
            return;
        }

        post(route("tire-description.store"), {
            preserveScroll: true,
            onSuccess: () =>
                Swal.fire({
                    icon: "success",
                    title: "Berhasil disimpan",
                    text: "Data Tire Description telah ditambahkan.",
                    timer: 1400,
                    showConfirmButton: false,
                }),
            onError: (validationErrors) => {
                const messages = Object.values(validationErrors).flat();
                Swal.fire({
                    icon: "error",
                    title: "Gagal menyimpan data",
                    html:
                        messages.length > 0
                            ? messages.join("<br>")
                            : "Periksa kembali isian form yang ditandai merah.",
                });
            },
        });
    };

    return (
        <DashboardLayout>
            <Container>
                <section className="flex h-[calc(100vh-7rem)] min-h-[520px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-800 shadow-sm">
                    <header className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-800 via-slate-700 to-blue-900 px-6 py-4 text-white">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">
                                    MasterSpec
                                </p>
                                <h1 className="mt-1 text-2xl font-bold">
                                    Add Tire Description
                                </h1>
                                <p className="mt-1 text-sm text-slate-300">
                                    Lengkapi data sesuai kolom pada daftar Tire
                                    Description.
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
                                                    {field.required && (
                                                        <span className="ml-1 text-red-500">
                                                            *
                                                        </span>
                                                    )}
                                                </label>
                                                {field.type === "select" ? (
                                                    <select
                                                        id={field.key}
                                                        value={data[field.key]}
                                                        disabled={
                                                            field.key ===
                                                                "type_drum" &&
                                                            data.type_machine !==
                                                                "Two Stage"
                                                        }
                                                        onChange={(event) =>
                                                            handleChange(
                                                                field.key,
                                                                event.target
                                                                    .value,
                                                            )
                                                        }
                                                        className="w-full rounded-lg border-slate-300 bg-slate-50 px-3 py-2.5 text-sm shadow-sm transition focus:border-blue-500 focus:bg-white focus:ring-blue-500 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
                                                    >
                                                        <option value="">
                                                            {field.key ===
                                                                "type_drum" &&
                                                            data.type_machine !==
                                                                "Two Stage"
                                                                ? "Tidak tersedia"
                                                                : `Pilih ${field.label.toLowerCase()}`}
                                                        </option>
                                                        {field.options.map(
                                                            (option) => (
                                                                <option
                                                                    key={option}
                                                                    value={
                                                                        option
                                                                    }
                                                                >
                                                                    {option}
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>
                                                ) : field.type ===
                                                  "textarea" ? (
                                                    <textarea
                                                        id={field.key}
                                                        rows="3"
                                                        value={data[field.key]}
                                                        onChange={(event) =>
                                                            handleChange(
                                                                field.key,
                                                                event.target
                                                                    .value,
                                                            )
                                                        }
                                                        placeholder={
                                                            field.placeholder
                                                        }
                                                        className="w-full rounded-lg border-slate-300 bg-slate-50 px-3 py-2.5 text-sm shadow-sm transition focus:border-blue-500 focus:bg-white focus:ring-blue-500"
                                                    />
                                                ) : (
                                                    <input
                                                        id={field.key}
                                                        type="text"
                                                        required={Boolean(
                                                            field.required,
                                                        )}
                                                        value={data[field.key]}
                                                        readOnly={
                                                            field.key ===
                                                            "pic_spec"
                                                        }
                                                        onChange={(event) =>
                                                            handleChange(
                                                                field.key,
                                                                event.target
                                                                    .value,
                                                            )
                                                        }
                                                        placeholder={
                                                            field.placeholder
                                                        }
                                                        className="w-full rounded-lg border-slate-300 bg-slate-50 px-3 py-2.5 text-sm shadow-sm transition focus:border-blue-500 focus:bg-white focus:ring-blue-500 read-only:cursor-not-allowed read-only:bg-slate-200 read-only:text-slate-600"
                                                    />
                                                )}
                                                {errors[field.key] && (
                                                    <p className="mt-1 text-xs font-medium text-red-600">
                                                        {errors[field.key]}
                                                    </p>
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
                                className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <i
                                    className={`mr-2 fa-solid ${processing ? "fa-spinner fa-spin" : "fa-floppy-disk"}`}
                                />
                                {processing ? "Menyimpan..." : "Simpan"}
                            </button>
                        </footer>
                    </form>
                </section>
            </Container>
        </DashboardLayout>
    );
}

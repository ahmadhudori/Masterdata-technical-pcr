import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import { Link, usePage } from "@inertiajs/react";

const fieldGroups = [
    [
        { key: "code", label: "CODE" },
        { key: "status", label: "STATUS" },
        { key: "machine", label: "MACHINE", type: "select", options: ["PCR S", "LTR S"] },
        { key: "type_machine", label: "TYPE MACHINE", type: "select", options: ["One Stage", "Two Stage"] },
        { key: "size", label: "SIZE" },
        { key: "pattern", label: "PATTERN" },
        { key: "load_index", label: "LOAD INDEX" },
        { key: "e_reg", label: "E REG" },
    ],
    [
        { key: "approval_number", label: "APPROVAL NUMBER" },
        { key: "mold_number", label: "MOLD NUMBER" },
        { key: "type_status", label: "TYPE STATUS", type: "select", options: ["Test", "Regular"] },
        { key: "size_status", label: "SIZE STATUS", type: "select", options: ["Active", "Inactive"] },
        { key: "type_drum", label: "TYPE DRUM", type: "select", options: ["Tebal", "Tipis"] },
        { key: "pic_spec", label: "PIC SPEC" },
        { key: "pic_konstruksi", label: "PIC KONSTRUKSI" },
        { key: "keterangan", label: "KETERANGAN", type: "textarea" },
    ],
];

export default function ViewFormTireDesc({ tireDesc }) {
    const { auth } = usePage().props;

    return (
        <DashboardLayout>
            <Container>
                <section className="flex h-[calc(100vh-7rem)] min-h-[520px] flex-col overflow-hidden rounded-lg border border-slate-300 bg-white text-slate-800 shadow-sm">
                    <header className="shrink-0 border-b border-slate-200 bg-gradient-to-r from-slate-800 via-slate-700 to-blue-900 px-6 py-4 text-white">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-200">MasterSpec</p>
                                <h1 className="mt-1 text-2xl font-bold">View Tire Description</h1>
                                <p className="mt-1 text-sm text-slate-300">Data hanya dapat dilihat dan tidak dapat diubah.</p>
                            </div>
                            <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium">{auth?.user?.roles?.[0]?.name ?? "Tech Spec"}</span>
                        </div>
                    </header>

                    <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-6">
                        <div className="grid gap-8 xl:grid-cols-2 xl:gap-x-10">
                            {fieldGroups.map((group, groupIndex) => (
                                <div key={groupIndex} className="space-y-5">
                                    {group.map((field) => (
                                        <div key={field.key}>
                                            <label htmlFor={field.key} className="mb-1.5 block text-sm font-semibold text-slate-700">{field.label}</label>
                                            {field.type === "select" ? (
                                                <select id={field.key} value={tireDesc?.[field.key] ?? ""} disabled className="w-full rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100">
                                                    <option value="">-</option>
                                                    {field.options.map((option) => <option key={option} value={option}>{option}</option>)}
                                                </select>
                                            ) : field.type === "textarea" ? (
                                                <textarea id={field.key} rows="3" value={tireDesc?.[field.key] ?? ""} readOnly disabled className="w-full resize-none rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100" />
                                            ) : (
                                                <input id={field.key} type="text" value={tireDesc?.[field.key] ?? ""} readOnly disabled className="w-full rounded-lg border-slate-300 bg-slate-200 px-3 py-2.5 text-sm text-slate-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-100" />
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                    </div>

                    <footer className="flex shrink-0 justify-end border-t border-slate-200 bg-slate-50 px-6 py-4">
                        <Link href={route("tire-description.index")} className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-100">
                            <i className="fa-solid fa-arrow-left mr-2" /> Batal
                        </Link>
                    </footer>
                </section>
            </Container>
        </DashboardLayout>
    );
}

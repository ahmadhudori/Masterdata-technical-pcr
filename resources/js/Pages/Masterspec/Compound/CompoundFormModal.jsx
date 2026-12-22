import { useEffect, useRef, useState } from "react";

// ============================================================================
// KOMPONEN: CompoundFormModal
// ============================================================================
// Modal Add / Edit / Copy / View untuk data Master Compound (Z) [TMCOMPD].

export default function CompoundFormModal({ open, mode, item, onClose, onSaved, onNotify }) {
    const [form, setForm] = useState({ code_compd: "", description: "", spgr: "", is_active: true });
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    const codeInputRef = useRef(null);
    const isView = mode === "view";
    const isEdit = mode === "edit";
    const isCopy = mode === "copy";

    // Inisialisasi isi form setiap kali modal dibuka
    useEffect(() => {
        if (!open) return;

        setErrors({});
        if (mode === "add") {
            setForm({ code_compd: "", description: "", spgr: "", is_active: true });
        } else if (isCopy && item) {
            setForm({
                code_compd: "",
                description: item.description || "",
                spgr: item.spgr || "",
                is_active: true,
            });
        } else if (item) {
            setForm({
                code_compd: item.code_compd || "",
                description: item.description || "",
                spgr: item.spgr || "",
                is_active: Boolean(item.is_active),
            });
        }

        if (!isView) setTimeout(() => codeInputRef.current?.focus(), 40);
    }, [open, mode, item]);

    // Tutup modal saat tombol Escape ditekan
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e) => {
            if (e.key === "Escape" && !submitting) onClose();
        };
        document.addEventListener("keydown", onKeyDown);
        return () => document.removeEventListener("keydown", onKeyDown);
    }, [open, submitting, onClose]);

    if (!open) return null;

    /** Menutup modal saat area gelap di luar kotak modal diklik */
    const handleBackdropClick = (e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
    };

    /** Menyimpan data baru (Add / Copy) atau perubahan (Edit) ke server */
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isView) return;

        setSubmitting(true);
        setErrors({});

        const payload = {
            code_compd: form.code_compd.trim(),
            description: form.description.trim(),
            spgr: form.spgr === "" ? "" : Number(form.spgr),
            is_active: Boolean(form.is_active),
        };

        try {
            const res = isEdit
                ? await window.axios.put(route("compound.update", item.id), payload)
                : await window.axios.post(route("compound.store"), payload);

            onSaved(res.data.item, isEdit);
            onNotify(res.data.message || "Data compound berhasil disimpan.", "success");
            onClose();
        } catch (err) {
            if (err?.response?.status === 422 && err.response.data?.errors) {
                setErrors(err.response.data.errors);
            } else {
                onNotify(err?.response?.data?.message || err.message || "Gagal menyimpan data compound.", "error");
            }
        } finally {
            setSubmitting(false);
        }
    };

    // Judul header sesuai mode
    let modalTitle = "Tambah Master Compound (Z)";
    if (isEdit) modalTitle = `Edit Compound — ${item?.code_compd || ""}`;
    else if (isCopy) modalTitle = `Copy Compound dari ${item?.code_compd || ""}`;
    else if (isView) modalTitle = `Detail Compound — ${item?.code_compd || ""}`;

    const fieldCls =
        "w-full h-9 px-2.5 text-sm rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30 disabled:bg-slate-100 dark:disabled:bg-gray-800 disabled:text-slate-600";

    return (
        <div
            className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
            onClick={handleBackdropClick}
        >
            <div className="w-full max-w-lg bg-white dark:bg-gray-800 border border-slate-300 dark:border-gray-600 rounded-lg overflow-hidden shadow-2xl">
                {/* Header Modal */}
                <div className="flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-gray-900 border-b border-slate-200 dark:border-gray-700">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-gray-100">{modalTitle}</h3>
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={onClose}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-700 dark:text-gray-100"
                    >
                        Tutup
                    </button>
                </div>

                {/* Form Isian */}
                <form onSubmit={handleSubmit} className="p-4 space-y-3.5 text-sm">
                    {/* CODE COMPD */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                            CODE COMPD <span className="text-red-600">*</span>
                        </label>
                        <input
                            ref={codeInputRef}
                            type="text"
                            maxLength={50}
                            disabled={isView}
                            value={form.code_compd}
                            onChange={(e) => setForm((f) => ({ ...f, code_compd: e.target.value }))}
                            placeholder="Contoh: Z051 / 25A12"
                            className={fieldCls}
                        />
                        {errors.code_compd && <p className="mt-1 text-xs text-red-600">{errors.code_compd[0]}</p>}
                    </div>

                    {/* DESCRIPTION */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                            DESCRIPTION
                        </label>
                        <input
                            type="text"
                            maxLength={150}
                            disabled={isView}
                            value={form.description}
                            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                            placeholder="Contoh: COMPOUND SO SIDEWALL"
                            className={fieldCls}
                        />
                        {errors.description && <p className="mt-1 text-xs text-red-600">{errors.description[0]}</p>}
                    </div>

                    {/* SPGR & STATUS */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                                SPGR (Specific Gravity) <span className="text-red-600">*</span>
                            </label>
                            <input
                                type="number"
                                step="0.001"
                                min="0"
                                max="99.999"
                                disabled={isView}
                                value={form.spgr}
                                onChange={(e) => setForm((f) => ({ ...f, spgr: e.target.value }))}
                                placeholder="Contoh: 1.096"
                                className={fieldCls}
                            />
                            {errors.spgr && <p className="mt-1 text-xs text-red-600">{errors.spgr[0]}</p>}
                        </div>

                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-gray-300 mb-1">
                                STATUS <span className="text-red-600">*</span>
                            </label>
                            <select
                                disabled={isView}
                                value={form.is_active ? "1" : "0"}
                                onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.value === "1" }))}
                                className="w-full h-9 py-0 pl-2.5 pr-8 text-sm leading-tight rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-slate-900 dark:text-gray-100 focus:border-blue-600 focus:ring-1 focus:ring-blue-500/30 disabled:bg-slate-100 dark:disabled:bg-gray-800"
                            >
                                <option value="1">Active</option>
                                <option value="0">Non Active</option>
                            </select>
                        </div>
                    </div>

                    {/* Informasi Audit (ditampilkan pada mode View & Edit) */}
                    {(isView || isEdit) && item && (
                        <div className="p-3 rounded-md bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-700 text-xs grid grid-cols-2 gap-2 text-slate-600 dark:text-gray-300">
                            <div>
                                <span className="font-semibold text-slate-500">Created By:</span> {item.created_by}
                            </div>
                            <div>
                                <span className="font-semibold text-slate-500">Created Date:</span> {item.created_at_str}
                            </div>
                            <div>
                                <span className="font-semibold text-slate-500">Updated By:</span> {item.updated_by}
                            </div>
                            <div>
                                <span className="font-semibold text-slate-500">Updated Date:</span> {item.updated_at_str}
                            </div>
                        </div>
                    )}

                    {/* Footer Tombol */}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-gray-700">
                        <button
                            type="button"
                            disabled={submitting}
                            onClick={onClose}
                            className="px-3.5 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-slate-100 dark:hover:bg-gray-600 text-slate-700 dark:text-gray-100"
                        >
                            {isView ? "Tutup" : "Batal"}
                        </button>
                        {!isView && (
                            <button
                                type="submit"
                                disabled={submitting}
                                className="px-4 py-1.5 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
                            >
                                {submitting ? "Menyimpan..." : isEdit ? "Simpan Perubahan" : "Simpan"}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
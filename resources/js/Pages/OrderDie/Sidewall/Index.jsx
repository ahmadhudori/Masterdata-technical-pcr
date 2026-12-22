import { useEffect, useRef, useState } from "react";
import { Head, router } from "@inertiajs/react";
import { T107Contour, CompoundPreview } from "./SidewallCharts";
import DashboardLayout from "@/Layouts/DashboardLayout";
import Container from "@/Components/Container";

export default function Index({ formData, result }) {
    const [data, setData] = useState(formData);
    const [processing, setProcessing] = useState(false);

    // Sinkronisasi state ketika Laravel mengirim formData terbaru
    useEffect(() => {
        setData(formData);
    }, [formData]);

    // Mengubah nilai pada bagian meta
    const updateMeta = (key, value) => {
        setData((prev) => ({
            ...prev,
            meta: {
                ...prev.meta,
                [key]: value,
            },
        }));
    };

    // Mengubah nilai checkbox
    const updateOption = (key, checked) => {
        setData((prev) => ({
            ...prev,
            [key]: checked ? 1 : 0,
        }));
    };

    // Mengubah nilai GA pada titik tertentu
    const updateGauge = (index, value) => {
        setData((prev) => {
            const gauges = [...prev.gauges];
            gauges[index] = value === "" ? "" : Number(value);

            return {
                ...prev,
                gauges,
            };
        });
    };

    // Mengubah lebar segmen
    const updateSegment = (index, value) => {
        setData((prev) => {
            const segments = [...prev.segments];
            segments[index] = value === "" ? "" : Number(value);

            return {
                ...prev,
                segments,
            };
        });
    };

    // Menambah satu segmen dan satu titik GA
    const addOuterRow = () => {
        setData((prev) => ({
            ...prev,
            segments: [...prev.segments, 10],
            gauges: [...prev.gauges, 1.0],
        }));
    };

    // Menghapus titik dan segmen terkait
    const removeOuterRow = (index) => {
        if (data.gauges.length <= 2) {
            alert("Minimal 1 segmen (2 titik).");
            return;
        }

        setData((prev) => {
            const gauges = [...prev.gauges];
            const segments = [...prev.segments];

            gauges.splice(index, 1);
            segments.splice(index - 1, 1);

            return {
                ...prev,
                gauges,
                segments,
            };
        });
    };

    // Menghitung posisi X kumulatif
    const getCumulativeX = (index) => {
        return data.segments
            .slice(0, index)
            .reduce((total, width) => total + (Number(width) || 0), 0);
    };

    // Total Width kontur luar
    const totalWidth = data.segments.reduce(
        (total, width) => total + (Number(width) || 0),
        0,
    );

    // Mengubah salah satu field pada compound
    const updateComponentField = (index, key, value) => {
        setData((prev) => ({
            ...prev,
            components: prev.components.map((component, i) =>
                i === index ? { ...component, [key]: value } : component,
            ),
        }));
    };

    // Memilih compound sebagai Induk / Sisa
    const setMainCompound = (selectedIndex) => {
        setData((prev) => ({
            ...prev,
            components: prev.components.map((component, index) => {
                const updated = {
                    ...component,
                    is_main: index === selectedIndex ? 1 : 0,
                };

                // Compound yang bukan Induk/Sisa harus memiliki
                // minimal 2 titik untuk detail potongannya.
                if (!updated.is_main) {
                    const { widths, gauges } = getCompoundRows(updated);

                    updated.widths = widths;
                    updated.gauges = gauges;
                }

                return updated;
            }),
        }));
    };

    // Menambahkan compound baru
    const addCompound = () => {
        setData((prev) => {
            const ref = prev.components[0] || {
                code_no: "",
                length: 1500,
            };

            return {
                ...prev,
                components: [
                    ...prev.components,
                    {
                        name: `Comp ${prev.components.length + 1}`,
                        code_no: ref.code_no || "",
                        compd: "",
                        length: ref.length || 1500,
                        no: 2,
                        grav: 1.1,
                        is_main: 0,
                        widths: [0, 15],
                        gauges: [0.5, 2.5],
                    },
                ],
            };
        });
    };

    // Menghapus compound
    const removeCompound = (index) => {
        if (data.components.length <= 1) {
            window.alert("Minimal harus ada 1 compound.");
            return;
        }

        setData((prev) => {
            const removedMain = Boolean(prev.components[index]?.is_main);

            const remaining = prev.components.filter((_, i) => i !== index);

            // Jika compound utama dihapus, pilih compound pertama.
            // Jika tidak, pertahankan compound utama sebelumnya.
            let mainIndex = removedMain
                ? 0
                : remaining.findIndex((component) =>
                      Boolean(component.is_main),
                  );

            // Pengaman jika tidak ada compound utama.
            if (mainIndex === -1) {
                mainIndex = 0;
            }

            const components = remaining.map((component, i) => {
                const isMain = i === mainIndex;

                const updated = {
                    ...component,
                    is_main: isMain ? 1 : 0,
                };

                if (!isMain) {
                    const { widths, gauges } = getCompoundRows(updated);

                    updated.widths = widths;
                    updated.gauges = gauges;
                }

                return updated;
            });

            return {
                ...prev,
                components,
            };
        });
    };

    // Memastikan data titik compound memiliki minimal 2 baris
    const getCompoundRows = (component) => {
        let widths = Array.isArray(component.widths)
            ? [...component.widths]
            : [];

        let gauges = Array.isArray(component.gauges)
            ? [...component.gauges]
            : [];

        if (gauges.length < 2) {
            widths = [0, 15];
            gauges = [0.5, 2.5];
        }

        while (widths.length < gauges.length) {
            widths.push(10);
        }

        return { widths, gauges };
    };

    // Mengubah Width atau GA pada detail compound
    const updateCompoundSegment = (componentIndex, rowIndex, field, value) => {
        setData((prev) => ({
            ...prev,
            components: prev.components.map((component, index) => {
                if (index !== componentIndex) return component;

                const { widths, gauges } = getCompoundRows(component);

                if (field === "widths") {
                    widths[rowIndex] = value;
                } else {
                    gauges[rowIndex] = value;
                }

                return {
                    ...component,
                    widths,
                    gauges,
                };
            }),
        }));
    };

    // Menambahkan segmen pada compound
    const addCompoundSegment = (componentIndex) => {
        setData((prev) => ({
            ...prev,
            components: prev.components.map((component, index) => {
                if (index !== componentIndex) return component;

                const { widths, gauges } = getCompoundRows(component);

                return {
                    ...component,
                    widths: [...widths, 10],
                    gauges: [...gauges, 1.0],
                };
            }),
        }));
    };

    // Menghapus titik / segmen pada compound
    const removeCompoundSegment = (componentIndex, rowIndex) => {
        const component = data.components[componentIndex];
        const { widths, gauges } = getCompoundRows(component);

        if (gauges.length <= 2) {
            window.alert("Minimal 1 segmen (2 titik).");
            return;
        }

        setData((prev) => ({
            ...prev,
            components: prev.components.map((item, index) => {
                if (index !== componentIndex) return item;

                const newWidths = [...widths];
                const newGauges = [...gauges];

                newWidths.splice(rowIndex, 1);
                newGauges.splice(rowIndex, 1);

                return {
                    ...item,
                    widths: newWidths,
                    gauges: newGauges,
                };
            }),
        }));
    };

    // Mengirim data ke Laravel untuk dihitung
    const handleGenerate = (event) => {
        event.preventDefault();

        // Pastikan selalu ada satu compound utama.
        let mainIndex = data.components.findIndex((component) =>
            Boolean(component.is_main),
        );

        if (mainIndex === -1) {
            mainIndex = 0;
        }

        // Normalisasi seluruh data compound.
        const normalizedData = {
            ...data,
            components: data.components.map((component, index) => {
                const isMain = index === mainIndex;

                const updated = {
                    ...component,
                    is_main: isMain ? 1 : 0,
                };

                if (!isMain) {
                    const { widths, gauges } = getCompoundRows(updated);

                    updated.widths = widths;
                    updated.gauges = gauges;
                }

                return updated;
            }),
        };

        setData(normalizedData);
        setProcessing(true);

        router.post(
            "/oder-die/sidewall/calculate",
            {
                payload_json: JSON.stringify(normalizedData),
            },
            {
                preserveScroll: true,
                onFinish: () => setProcessing(false),
            },
        );
    };

    // Field identitas dokumen
    const metaFields = [
        { key: "assembly", label: "ASSEMBLY" },
        { key: "die_no", label: "DIE NO." },
        { key: "code_no", label: "CODE NO. (Kontur)" },
        { key: "gt", label: "KODE KIRI BAWAH" },
        { key: "date", label: "DATE" },
        { key: "size", label: "SIZE" },
        { key: "design", label: "DESIGN" },
        { key: "spec_no", label: "SPEC. NO." },
        { key: "rev_no", label: "REV. NO." },
    ];

    return (
        <>
            <DashboardLayout>
                <Container>
                    <Head title="Sidewall Contour Spec Generator" />

                    <div className="min-h-screen bg-slate-100 px-4 py-6 text-slate-800">
                        <div className="mx-auto max-w-7xl space-y-6">
                            {/* JUDUL HALAMAN */}
                            <div>
                                <h1 className="text-2xl font-bold">
                                    Sidewall Contour Spec Generator
                                </h1>

                                <p className="mt-1 text-sm text-slate-500">
                                    T1-07 Sidewall Contour Specification
                                </p>
                            </div>

                            <form
                                onSubmit={handleGenerate}
                                className="space-y-6"
                            >
                                {/* BAGIAN 1: IDENTITAS DOKUMEN */}
                                <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                                        <h2 className="text-base font-bold">
                                            1. Identitas Dokumen
                                        </h2>

                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const blob = new Blob(
                                                        [
                                                            JSON.stringify(
                                                                data,
                                                                null,
                                                                2,
                                                            ),
                                                        ],
                                                        {
                                                            type: "application/json",
                                                        },
                                                    );

                                                    const url =
                                                        URL.createObjectURL(
                                                            blob,
                                                        );
                                                    const link =
                                                        document.createElement(
                                                            "a",
                                                        );

                                                    link.href = url;
                                                    link.download = `${data.meta.spec_no || "sidewall-spec"}.json`;

                                                    link.click();
                                                    URL.revokeObjectURL(url);
                                                }}
                                                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100"
                                            >
                                                Simpan JSON
                                            </button>

                                            <label className="cursor-pointer rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100">
                                                Muat JSON
                                                <input
                                                    type="file"
                                                    accept=".json"
                                                    className="hidden"
                                                    onChange={(event) => {
                                                        const file =
                                                            event.target
                                                                .files?.[0];

                                                        if (!file) return;

                                                        const reader =
                                                            new FileReader();

                                                        reader.onload = () => {
                                                            try {
                                                                const parsed =
                                                                    JSON.parse(
                                                                        reader.result,
                                                                    );

                                                                if (
                                                                    !parsed ||
                                                                    !Array.isArray(
                                                                        parsed.segments,
                                                                    ) ||
                                                                    !Array.isArray(
                                                                        parsed.gauges,
                                                                    ) ||
                                                                    !Array.isArray(
                                                                        parsed.components,
                                                                    ) ||
                                                                    !parsed.meta
                                                                ) {
                                                                    throw new Error(
                                                                        "Format tidak sesuai",
                                                                    );
                                                                }

                                                                setData(parsed);
                                                            } catch {
                                                                alert(
                                                                    "File JSON tidak valid.",
                                                                );
                                                            }

                                                            event.target.value =
                                                                "";
                                                        };

                                                        reader.readAsText(file);
                                                    }}
                                                />
                                            </label>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                        {metaFields.map((field) => (
                                            <div key={field.key}>
                                                <label className="mb-1 block text-xs font-semibold text-slate-600">
                                                    {field.label}
                                                </label>

                                                <input
                                                    type="text"
                                                    value={
                                                        data.meta[field.key] ??
                                                        ""
                                                    }
                                                    onChange={(event) =>
                                                        updateMeta(
                                                            field.key,
                                                            event.target.value,
                                                        )
                                                    }
                                                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* BAGIAN 2: KONTUR LUAR */}
                                <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                                        <div>
                                            <h2 className="text-base font-bold">
                                                2. Width Total & GA Total
                                            </h2>

                                            <p className="mt-1 text-sm text-slate-500">
                                                Total Width:{" "}
                                                <span className="font-bold text-blue-600">
                                                    {totalWidth.toFixed(2)} mm
                                                </span>
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={addOuterRow}
                                            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                                        >
                                            + Tambah Segmen
                                        </button>
                                    </div>

                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[750px] border-collapse text-sm">
                                            <thead>
                                                <tr className="bg-slate-50 text-left">
                                                    <th className="w-16 border border-slate-200 p-3">
                                                        Titik
                                                    </th>

                                                    <th className="border border-slate-200 p-3">
                                                        Lebar Segmen (mm)
                                                    </th>

                                                    <th className="w-40 border border-slate-200 p-3 text-center">
                                                        Posisi X Kumulatif (mm)
                                                    </th>

                                                    <th className="border border-slate-200 p-3">
                                                        Ketebalan GA. Total (mm)
                                                    </th>

                                                    <th className="w-24 border border-slate-200 p-3 text-center">
                                                        Aksi
                                                    </th>
                                                </tr>
                                            </thead>

                                            <tbody>
                                                {data.gauges.map(
                                                    (gauge, index) => {
                                                        const segmentWidth =
                                                            index === 0
                                                                ? 0
                                                                : Number(
                                                                      data
                                                                          .segments[
                                                                          index -
                                                                              1
                                                                      ],
                                                                  ) || 0;

                                                        return (
                                                            <tr
                                                                key={index}
                                                                className="hover:bg-slate-50"
                                                            >
                                                                {/* NOMOR TITIK */}
                                                                <td className="border border-slate-200 p-3 font-semibold">
                                                                    #{index}
                                                                </td>

                                                                {/* LEBAR SEGMEN */}
                                                                <td className="border border-slate-200 p-2">
                                                                    <input
                                                                        type="number"
                                                                        step="any"
                                                                        min={
                                                                            index ===
                                                                            0
                                                                                ? "0"
                                                                                : "0.1"
                                                                        }
                                                                        readOnly={
                                                                            index ===
                                                                            0
                                                                        }
                                                                        value={
                                                                            index ===
                                                                            0
                                                                                ? 0
                                                                                : (data
                                                                                      .segments[
                                                                                      index -
                                                                                          1
                                                                                  ] ??
                                                                                  "")
                                                                        }
                                                                        onChange={(
                                                                            event,
                                                                        ) =>
                                                                            updateSegment(
                                                                                index -
                                                                                    1,
                                                                                event
                                                                                    .target
                                                                                    .value,
                                                                            )
                                                                        }
                                                                        className={`w-full rounded border border-slate-300 px-3 py-2 outline-none focus:border-blue-500 ${
                                                                            index ===
                                                                            0
                                                                                ? "cursor-not-allowed bg-slate-100 text-slate-500"
                                                                                : ""
                                                                        }`}
                                                                    />
                                                                </td>

                                                                {/* POSISI X KUMULATIF */}
                                                                <td className="border border-slate-200 bg-slate-50 p-3 text-center font-bold">
                                                                    {getCumulativeX(
                                                                        index,
                                                                    ).toFixed(
                                                                        2,
                                                                    )}
                                                                </td>

                                                                {/* GA TOTAL */}
                                                                <td className="border border-slate-200 p-2">
                                                                    <input
                                                                        type="number"
                                                                        step="any"
                                                                        min="0"
                                                                        value={
                                                                            gauge
                                                                        }
                                                                        onChange={(
                                                                            event,
                                                                        ) =>
                                                                            updateGauge(
                                                                                index,
                                                                                event
                                                                                    .target
                                                                                    .value,
                                                                            )
                                                                        }
                                                                        className="w-full rounded border border-slate-300 px-3 py-2 outline-none focus:border-blue-500"
                                                                    />
                                                                </td>

                                                                {/* AKSI */}
                                                                <td className="border border-slate-200 p-2 text-center">
                                                                    {index >
                                                                        0 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                removeOuterRow(
                                                                                    index,
                                                                                )
                                                                            }
                                                                            className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                                                                        >
                                                                            Hapus
                                                                        </button>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    },
                                                )}
                                            </tbody>
                                        </table>
                                    </div>

                                    <div className="mt-4 rounded-md bg-blue-50 p-3 text-sm text-blue-800">
                                        <p>
                                            <strong>Catatan:</strong> Titik #0
                                            merupakan posisi awal kontur. Lebar
                                            segmen berikutnya dijumlahkan secara
                                            kumulatif untuk memperoleh posisi X.
                                        </p>
                                    </div>
                                </section>

                                {/* PENGATURAN T1-07 */}
                                <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
                                    <h2 className="mb-4 text-base font-bold">
                                        Pengaturan Kontur
                                    </h2>

                                    <div className="flex flex-wrap gap-6">
                                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    data.show_splice_dim,
                                                )}
                                                onChange={(event) =>
                                                    updateOption(
                                                        "show_splice_dim",
                                                        event.target.checked,
                                                    )
                                                }
                                                className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                            />
                                            Tampilkan Dimensi Splice di T1-07
                                        </label>

                                        <label className="flex cursor-pointer items-center gap-2 text-sm">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(
                                                    data.color_mode,
                                                )}
                                                onChange={(event) =>
                                                    updateOption(
                                                        "color_mode",
                                                        event.target.checked,
                                                    )
                                                }
                                                className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                            />
                                            Warna Komponen di T1-07
                                        </label>
                                    </div>
                                </section>

                                {/* BAGIAN 3: DAFTAR COMPOUND */}
                                <div className="mb-6 rounded-lg border border-gray-300 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3 dark:border-gray-700">
                                        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">
                                            3. Daftar Compound
                                        </h2>

                                        <button
                                            type="button"
                                            onClick={addCompound}
                                            className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                                        >
                                            + Tambah Compound
                                        </button>
                                    </div>

                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[950px] border-collapse text-sm">
                                            <thead>
                                                <tr className="bg-gray-100 text-left text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                                                    <th className="border border-gray-300 p-2 text-center dark:border-gray-600">
                                                        Induk / Sisa
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        Nama Compound
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        CODE NO.
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        COMP'D
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        LENGTH (mm)
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        NO.
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        GRAV.
                                                    </th>
                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                        Aksi
                                                    </th>
                                                </tr>
                                            </thead>

                                            <tbody>
                                                {data.components.map(
                                                    (component, index) => (
                                                        <tr
                                                            key={index}
                                                            className="text-gray-700 dark:text-gray-200"
                                                        >
                                                            <td className="border border-gray-300 p-2 text-center dark:border-gray-600">
                                                                <input
                                                                    type="radio"
                                                                    name="main_comp_radio"
                                                                    checked={Boolean(
                                                                        component.is_main,
                                                                    )}
                                                                    onChange={() =>
                                                                        setMainCompound(
                                                                            index,
                                                                        )
                                                                    }
                                                                    className="h-4 w-4 cursor-pointer accent-blue-600"
                                                                />
                                                            </td>

                                                            {[
                                                                [
                                                                    "name",
                                                                    "text",
                                                                ],
                                                                [
                                                                    "code_no",
                                                                    "text",
                                                                ],
                                                                [
                                                                    "compd",
                                                                    "text",
                                                                ],
                                                                [
                                                                    "length",
                                                                    "number",
                                                                ],
                                                                [
                                                                    "no",
                                                                    "number",
                                                                ],
                                                                [
                                                                    "grav",
                                                                    "number",
                                                                ],
                                                            ].map(
                                                                ([
                                                                    key,
                                                                    type,
                                                                ]) => (
                                                                    <td
                                                                        key={
                                                                            key
                                                                        }
                                                                        className="border border-gray-300 p-2 dark:border-gray-600"
                                                                    >
                                                                        <input
                                                                            type={
                                                                                type
                                                                            }
                                                                            step={
                                                                                type ===
                                                                                "number"
                                                                                    ? "any"
                                                                                    : undefined
                                                                            }
                                                                            value={
                                                                                component[
                                                                                    key
                                                                                ] ??
                                                                                ""
                                                                            }
                                                                            onChange={(
                                                                                e,
                                                                            ) => {
                                                                                const rawValue =
                                                                                    e
                                                                                        .target
                                                                                        .value;

                                                                                const value =
                                                                                    type ===
                                                                                    "number"
                                                                                        ? rawValue ===
                                                                                          ""
                                                                                            ? ""
                                                                                            : Number(
                                                                                                  rawValue,
                                                                                              )
                                                                                        : rawValue;

                                                                                updateComponentField(
                                                                                    index,
                                                                                    key,
                                                                                    value,
                                                                                );
                                                                            }}
                                                                            className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100"
                                                                        />
                                                                    </td>
                                                                ),
                                                            )}

                                                            <td className="border border-gray-300 p-2 text-center dark:border-gray-600">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        removeCompound(
                                                                            index,
                                                                        )
                                                                    }
                                                                    className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                                                                >
                                                                    Hapus
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ),
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* DETAIL POTONGAN PER COMPOUND */}
                                <div className="mb-6 rounded-lg border border-gray-300 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                                    <div className="mb-4 border-b border-gray-200 pb-3 dark:border-gray-700">
                                        <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">
                                            Detail Potongan per Compound
                                        </h2>

                                        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                            Baris #0 = jarak mulai dari kiri,
                                            lalu lebar tiap segmen.
                                        </p>
                                    </div>

                                    {data.components
                                        .map((component, index) => ({
                                            ...component,
                                            originalIndex: index,
                                        }))
                                        .filter(
                                            (component) => !component.is_main,
                                        )
                                        .map((component) => {
                                            const componentIndex =
                                                component.originalIndex;
                                            const { widths, gauges } =
                                                getCompoundRows(component);

                                            const startX =
                                                parseFloat(widths[0]) || 0;

                                            const totalX = widths.reduce(
                                                (total, width) =>
                                                    total +
                                                    (parseFloat(width) || 0),
                                                0,
                                            );

                                            const compoundWidth =
                                                totalX - startX;

                                            return (
                                                <div
                                                    key={componentIndex}
                                                    className="mb-5 rounded-lg border border-gray-300 border-l-4 border-l-blue-600 bg-gray-50 p-4 dark:border-gray-600 dark:bg-gray-900"
                                                >
                                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                                                        <div>
                                                            <h3 className="font-semibold text-gray-800 dark:text-gray-100">
                                                                Potongan:{" "}
                                                                {component.name ||
                                                                    "(Tanpa Nama)"}
                                                            </h3>

                                                            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                                                                Rentang X:{" "}
                                                                {startX.toFixed(
                                                                    2,
                                                                )}{" "}
                                                                –{" "}
                                                                {totalX.toFixed(
                                                                    2,
                                                                )}{" "}
                                                                mm
                                                                {" | "}
                                                                Lebar:{" "}
                                                                {compoundWidth.toFixed(
                                                                    2,
                                                                )}{" "}
                                                                mm
                                                            </p>
                                                        </div>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                addCompoundSegment(
                                                                    componentIndex,
                                                                )
                                                            }
                                                            className="rounded-md bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                                                        >
                                                            + Tambah Segmen
                                                        </button>
                                                    </div>

                                                    <div className="overflow-x-auto">
                                                        <table className="w-full min-w-[650px] border-collapse text-sm">
                                                            <thead>
                                                                <tr className="bg-gray-200 text-left text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                                        Titik
                                                                    </th>
                                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                                        Mulai X
                                                                        (#0) /
                                                                        Lebar
                                                                        Segmen
                                                                        (mm)
                                                                    </th>
                                                                    <th className="border border-gray-300 p-2 text-center dark:border-gray-600">
                                                                        Posisi X
                                                                        (mm)
                                                                    </th>
                                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                                        GA (mm)
                                                                    </th>
                                                                    <th className="border border-gray-300 p-2 dark:border-gray-600">
                                                                        Aksi
                                                                    </th>
                                                                </tr>
                                                            </thead>

                                                            <tbody>
                                                                {gauges.map(
                                                                    (
                                                                        ga,
                                                                        rowIndex,
                                                                    ) => {
                                                                        const currentX =
                                                                            widths
                                                                                .slice(
                                                                                    0,
                                                                                    rowIndex +
                                                                                        1,
                                                                                )
                                                                                .reduce(
                                                                                    (
                                                                                        total,
                                                                                        width,
                                                                                    ) =>
                                                                                        total +
                                                                                        (parseFloat(
                                                                                            width,
                                                                                        ) ||
                                                                                            0),
                                                                                    0,
                                                                                );

                                                                        return (
                                                                            <tr
                                                                                key={
                                                                                    rowIndex
                                                                                }
                                                                                className="text-gray-700 dark:text-gray-200"
                                                                            >
                                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                                    {rowIndex ===
                                                                                    0
                                                                                        ? "#0 (Awal)"
                                                                                        : `#${rowIndex}`}
                                                                                </td>

                                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                                    <input
                                                                                        type="number"
                                                                                        step="any"
                                                                                        min={
                                                                                            rowIndex ===
                                                                                            0
                                                                                                ? 0
                                                                                                : 0.1
                                                                                        }
                                                                                        value={
                                                                                            widths[
                                                                                                rowIndex
                                                                                            ] ??
                                                                                            0
                                                                                        }
                                                                                        onChange={(
                                                                                            e,
                                                                                        ) =>
                                                                                            updateCompoundSegment(
                                                                                                componentIndex,
                                                                                                rowIndex,
                                                                                                "widths",
                                                                                                e
                                                                                                    .target
                                                                                                    .value ===
                                                                                                    ""
                                                                                                    ? ""
                                                                                                    : Number(
                                                                                                          e
                                                                                                              .target
                                                                                                              .value,
                                                                                                      ),
                                                                                            )
                                                                                        }
                                                                                        placeholder={
                                                                                            rowIndex ===
                                                                                            0
                                                                                                ? "0 jika dari ujung kiri"
                                                                                                : "Lebar segmen"
                                                                                        }
                                                                                        className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                                                                                    />
                                                                                </td>

                                                                                <td className="border border-gray-300 bg-gray-100 p-2 text-center font-semibold dark:border-gray-600 dark:bg-gray-800">
                                                                                    {currentX.toFixed(
                                                                                        2,
                                                                                    )}
                                                                                </td>

                                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                                    <input
                                                                                        type="number"
                                                                                        step="any"
                                                                                        min="0"
                                                                                        value={
                                                                                            ga
                                                                                        }
                                                                                        onChange={(
                                                                                            e,
                                                                                        ) =>
                                                                                            updateCompoundSegment(
                                                                                                componentIndex,
                                                                                                rowIndex,
                                                                                                "gauges",
                                                                                                e
                                                                                                    .target
                                                                                                    .value ===
                                                                                                    ""
                                                                                                    ? ""
                                                                                                    : Number(
                                                                                                          e
                                                                                                              .target
                                                                                                              .value,
                                                                                                      ),
                                                                                            )
                                                                                        }
                                                                                        className="w-full rounded border border-gray-300 bg-white px-2 py-1 text-sm text-gray-800 outline-none focus:border-blue-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                                                                                    />
                                                                                </td>

                                                                                <td className="border border-gray-300 p-2 text-center dark:border-gray-600">
                                                                                    {rowIndex >
                                                                                        0 && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() =>
                                                                                                removeCompoundSegment(
                                                                                                    componentIndex,
                                                                                                    rowIndex,
                                                                                                )
                                                                                            }
                                                                                            className="rounded bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700"
                                                                                        >
                                                                                            Hapus
                                                                                        </button>
                                                                                    )}
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    },
                                                                )}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                </div>

                                {/* TOMBOL GENERATE */}
                                <div className="flex flex-wrap items-center gap-3">
                                    <button
                                        type="submit"
                                        disabled={processing}
                                        className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {processing
                                            ? "Sedang Menghitung..."
                                            : "Generate Tabel & Kontur"}
                                    </button>
                                </div>
                            </form>

                            {/* HASIL PERHITUNGAN */}
                            {result && (
                                <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-800">
                                    <h2 className="mb-4 text-lg font-bold text-gray-800 dark:text-gray-100">
                                        Hasil Perhitungan Sidewall
                                    </h2>

                                    {/* PESAN ERROR */}
                                    {(result.errors ?? []).length > 0 && (
                                        <div className="mb-5 rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                                            <strong>
                                                Periksa kembali input Anda:
                                            </strong>

                                            <ul className="mt-2 list-inside list-disc">
                                                {(result.errors ?? []).map(
                                                    (error, index) => (
                                                        <li key={index}>
                                                            {error}
                                                        </li>
                                                    ),
                                                )}
                                            </ul>
                                        </div>
                                    )}

                                    {/* RINGKASAN PERHITUNGAN */}
                                    <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                                        <div className="rounded-md bg-slate-100 p-4 dark:bg-gray-700">
                                            <p className="text-sm text-gray-500 dark:text-gray-300">
                                                Total Width
                                            </p>
                                            <p className="text-xl font-bold text-gray-800 dark:text-white">
                                                {Number(
                                                    result.total_width ?? 0,
                                                ).toFixed(2)}{" "}
                                                mm
                                            </p>
                                        </div>

                                        <div className="rounded-md bg-slate-100 p-4 dark:bg-gray-700">
                                            <p className="text-sm text-gray-500 dark:text-gray-300">
                                                Total Area
                                            </p>
                                            <p className="text-xl font-bold text-gray-800 dark:text-white">
                                                {Number(
                                                    result.total_area_cm2 ?? 0,
                                                ).toFixed(3)}{" "}
                                                cm²
                                            </p>
                                        </div>

                                        <div className="rounded-md bg-slate-100 p-4 dark:bg-gray-700">
                                            <p className="text-sm text-gray-500 dark:text-gray-300">
                                                Maximum Gauge
                                            </p>
                                            <p className="text-xl font-bold text-gray-800 dark:text-white">
                                                {Number(
                                                    result.max_gauge ?? 0,
                                                ).toFixed(2)}{" "}
                                                mm
                                            </p>
                                        </div>
                                    </div>

                                    {/* TABEL HASIL COMPOUND */}
                                    <h3 className="mb-3 text-base font-semibold text-gray-800 dark:text-gray-100">
                                        Detail Hasil per Compound
                                    </h3>

                                    <div className="overflow-x-auto">
                                        <table className="w-full min-w-[1100px] border-collapse text-sm">
                                            <thead>
                                                <tr className="bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                                                    <th className="border border-gray-300 p-2">
                                                        COMPOUND
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        CODE NO.
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        COMP'D
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        WIDTH (mm)
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        LENGTH (mm)
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        Sec.Area (cm²)
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        Volume (cc)
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        Weight (kg)
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        NO.
                                                    </th>
                                                    <th className="border border-gray-300 p-2">
                                                        GRAV.
                                                    </th>
                                                </tr>
                                            </thead>

                                            <tbody>
                                                {Array.from(
                                                    {
                                                        length: Math.max(
                                                            5,
                                                            (
                                                                result.components ??
                                                                []
                                                            ).length,
                                                        ),
                                                    },
                                                    (_, index) =>
                                                        result.components?.[
                                                            index
                                                        ] ?? null,
                                                ).map((component, index) => (
                                                    <tr
                                                        key={index}
                                                        className="text-center text-gray-700 dark:text-gray-300"
                                                    >
                                                        {component ? (
                                                            <>
                                                                <td className="border border-gray-300 p-2 text-left dark:border-gray-600">
                                                                    {
                                                                        component.name
                                                                    }
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {
                                                                        component.code_no
                                                                    }
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {
                                                                        component.compd
                                                                    }
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.width_mm ??
                                                                            0,
                                                                    ).toFixed(
                                                                        1,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.length ??
                                                                            0,
                                                                    ).toFixed(
                                                                        0,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.sec_area_cm2 ??
                                                                            0,
                                                                    ).toFixed(
                                                                        3,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.volume_cc ??
                                                                            0,
                                                                    ).toFixed(
                                                                        3,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.weight_kg ??
                                                                            0,
                                                                    ).toFixed(
                                                                        3,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.no ??
                                                                            0,
                                                                    )}
                                                                </td>

                                                                <td className="border border-gray-300 p-2 dark:border-gray-600">
                                                                    {Number(
                                                                        component.grav ??
                                                                            0,
                                                                    ).toFixed(
                                                                        3,
                                                                    )}
                                                                </td>
                                                            </>
                                                        ) : (
                                                            <td
                                                                colSpan={10}
                                                                className="border border-gray-300 p-2 dark:border-gray-600"
                                                            >
                                                                &nbsp;
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* PREVIEW POTONGAN COMPOUND */}
                                    <CompoundPreview result={result} />

                                    {/* KONTUR T1-07 */}
                                    <div className="mt-6 overflow-hidden rounded-lg border border-gray-300 bg-white">
                                        <div className="border-b border-gray-300 p-4">
                                            <h3 className="font-bold text-gray-800">
                                                Kontur Sidewall T1-07
                                            </h3>
                                        </div>

                                        <div className="flex flex-col gap-4 p-4 md:flex-row">
                                            {/* INFORMASI DOKUMEN */}
                                            <div className="w-full shrink-0 text-sm leading-7 text-gray-800 md:w-[195px]">
                                                <div>ASSEMBLY</div>

                                                <div className="font-semibold">
                                                    {data.meta.assembly}
                                                </div>

                                                <div>
                                                    DIE NO. : {data.meta.die_no}
                                                </div>

                                                <div>
                                                    CODE NO. :{" "}
                                                    {data.meta.code_no}
                                                </div>

                                                <div className="mt-2 text-right font-semibold">
                                                    GA.
                                                </div>
                                            </div>

                                            {/* GAMBAR KONTUR */}
                                            <div className="min-w-0 flex-1">
                                                <T107Contour
                                                    result={result}
                                                    colorMode={Boolean(
                                                        data.color_mode,
                                                    )}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </section>
                            )}
                        </div>
                    </div>
                </Container>
            </DashboardLayout>
        </>
    );
}

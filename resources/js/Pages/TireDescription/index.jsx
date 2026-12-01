import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import AddFormReportPdm from "@/Pages/ReportPdm/TechKonstruksi/AddFormReportPdm";
import hasAnyPermission from "@/Utils/Permissions";
import { Link, useForm, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";

export default function Index({ oneStageData = [], twoStageData = [] }) {
    const { auth } = usePage().props;
    const [showOneStage, setShowOneStage] = useState(true);
    const [showTwoStage, setShowTwoStage] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");

    const filteredData = useMemo(() => {
        const combined = [
            ...(showOneStage
                ? oneStageData.map((item) => ({ ...item, stage: "One Stage" }))
                : []),
            ...(showTwoStage
                ? twoStageData.map((item) => ({ ...item, stage: "Two Stage" }))
                : []),
        ];

        const keyword = searchQuery.trim().toLowerCase();
        if (!keyword) return combined;

        return combined.filter((item) =>
            [
                item.code,
                item.status,
                item.pattern,
                item.size,
                item.machine,
                item.mold_number,
                item.load_index,
                item.drum,
                item.pic_update,
            ]
                .filter(Boolean)
                .some((val) => String(val).toLowerCase().includes(keyword)),
        );
    }, [oneStageData, twoStageData, showOneStage, showTwoStage, searchQuery]);

    const handleSearch = (e) => {
        e.preventDefault();
    };

    return (
        <DashboardLayout>
            <Container>
                <div className="bg-gray-800 p-6 text-white rounded-xl shadow-lg h-fit">
                    <h1 className="text-xl font-semibold mb-4">
                        List Tire Description
                    </h1>

                    <div>
                        <form
                            className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end"
                            onSubmit={handleSearch}
                        >
                            <div className="flex items-center gap-4">
                                <label className="inline-flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={showOneStage}
                                        onChange={(e) =>
                                            setShowOneStage(e.target.checked)
                                        }
                                        className="rounded border-gray-600 bg-gray-700"
                                    />
                                    <span>
                                        {" "}
                                        <i className="fa-solid fa-user-gear"></i>{" "}
                                        One Stage
                                    </span>
                                </label>
                                <label className="inline-flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={showTwoStage}
                                        onChange={(e) => {
                                            setShowTwoStage(e.target.checked);
                                        }}
                                        className="rounded border-gray-600 bg-gray-700"
                                    />
                                    <span>
                                        {" "}
                                        <i className="fa-solid fa-users-gear"></i>{" "}
                                        Two Stage
                                    </span>
                                </label>
                            </div>
                            <div className="flex w-full sm:w-auto">
                                <input
                                    type="text"
                                    placeholder="Cari Spesifikasi..."
                                    className="min-w-0 flex-1 px-4 py-2 rounded-md bg-gray-700 border border-gray-600 focus:outline-none sm:w-64 sm:flex-none"
                                    value={searchQuery}
                                    onChange={(e) =>
                                        setSearchQuery(e.target.value)
                                    }
                                />
                                <button
                                    className="ml-2 px-4 py-2 bg-blue-600 rounded-md hover:bg-blue-700"
                                    type="submit"
                                >
                                    <i className="fa-solid fa-magnifying-glass"></i>{" "}
                                    Cari
                                </button>
                            </div>
                        </form>
                    </div>
                    <div className="w-full overflow-auto max-h-[28rem]">
                        <table className="min-w-full text-sm text-left">
                            <thead className="bg-gray-700 text-gray-300 sticky top-0 h-10">
                                <tr>
                                    <th className="p-3 whitespace-nowrap">
                                        Code
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Status
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Pattern
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Size
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Type Machine
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Mold Number
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Load Index
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Type Drum
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        Tanggal Update
                                    </th>
                                    <th className="p-3 whitespace-nowrap">
                                        PIC Update
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="h-full overflow-scroll">
                                {filteredData.length === 0 ? (
                                    <tr className="bg-gray-700 text-gray-400">
                                        <td
                                            colSpan={10}
                                            className="p-4 text-center"
                                        >
                                            {!showOneStage && !showTwoStage
                                                ? "Pilih minimal satu stage (One Stage atau Two Stage) untuk menampilkan data."
                                                : "Data tidak ditemukan."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredData.map((item) => (
                                        <tr
                                            key={`${item.stage}-${item.id}`}
                                            className="bg-gray-600 text-gray-300 hover:bg-gray-500"
                                        >
                                            <td className="p-3 whitespace-nowrap">
                                                {item.code}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.status}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.pattern}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.size}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.machine}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.mold_number}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.load_index}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.drum ?? "-"}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {item.updated_at}
                                            </td>
                                            <td className="p-3 whitespace-nowrap">
                                                {auth.user.name}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-center gap-10 justify-end mt-4">
                        <div className="flex items-center gap-2 mt-4">
                            <label htmlFor="total-size">Total : </label>
                            <input
                                id="total-size"
                                type="text"
                                disabled
                                value={filteredData.length}
                                placeholder="Total Size"
                                className="w-32 px-3 py-2 rounded-md bg-gray-700 border border-gray-600 focus:outline-none"
                            />
                        </div>
                        {hasAnyPermission(["report pdm create"]) && (
                            <button
                                // onClick={() => setShowAddForm(true)}
                                className="mt-4 px-4 py-2 bg-green-600 rounded-md hover:bg-green-700"
                            >
                                <i className="fa-solid fa-circle-plus"></i> Add
                            </button>
                        )}
                        <button className="mt-4 ml-2 px-4 py-2 bg-blue-600 rounded-md hover:bg-blue-700">
                            <i className="fa-solid fa-pen"></i> Edit
                        </button>
                        <button className="mt-4 ml-2 px-4 py-2 bg-red-600 rounded-md hover:bg-red-700">
                            <i className="fa-solid fa-trash"></i> Delete
                        </button>
                        <button className="mt-4 ml-2 px-4 py-2 bg-yellow-600 rounded-md hover:bg-yellow-700">
                            <i className="fa-solid fa-circle-xmark"></i> Close
                        </button>
                    </div>
                </div>
                {/* <AddFormReportPdm
                    isOpen={showAddForm}
                    onClose={() => setShowAddForm(false)}
                /> */}
            </Container>
        </DashboardLayout>
    );
}

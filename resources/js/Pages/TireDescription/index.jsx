import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import AddFormTireDesc from "@/Pages/TireDescription/AddFormTireDesc";
import hasAnyPermission from "@/Utils/Permissions";
import { Link, useForm, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";

export default function Index({ oneStageData = [], twoStageData = [] }) {
    const { auth } = usePage().props;
    const [showOneStage, setShowOneStage] = useState(true);
    const [showTwoStage, setShowTwoStage] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [showAddForm, setShowAddForm] = useState(false);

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
                item.machine,
                item.size,
                item.pattern,
                item.load_index,
                item.e_reg,
                item.approval_number,
                item.mold_number,
                item.tipe_status,
                item.size_status,
                item.tipe_drum,
                item.pic_spec,
                item.pic_konstruksi,
                item.created_at,
                item.updated_at,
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
                <div className="bg-gray-800 p-6 text-white rounded-xl shadow-lg h-[88vh] flex flex-col">
                    <h1 className="text-xl font-semibold mb-4">
                        List Tire Description
                    </h1>
                    <div className="h-full flex flex-col justify-evenly">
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
                                                setShowOneStage(
                                                    e.target.checked,
                                                )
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
                                                setShowTwoStage(
                                                    e.target.checked,
                                                );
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
                                    <span className="text-4xl">
                                        <i className="fa-solid fa-magnifying-glass"></i>{" "}
                                    </span>
                                </div>
                            </form>
                        </div>
                        <div className="w-full overflow-auto max-h-[68%]">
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
                                            Type Machine
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Size
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Pattern
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Load Index
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            E Reg
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Approval Number
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Mold Number
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Tipe status
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Size status
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Tipe Drum
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Pic Spec
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Pic Konstruksi
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Created_at
                                        </th>
                                        <th className="p-3 whitespace-nowrap">
                                            Updated_at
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
                                                    {item.machine}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.size}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.pattern}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.load_index}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.e_reg}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.approval_number}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.mold_number}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.tipe_status}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.size_status}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.tipe_drum ?? "-"}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.pic_spec ?? "-"}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.pic_konstruksi ?? "-"}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.created_at}
                                                </td>
                                                <td className="p-3 whitespace-nowrap">
                                                    {item.updated_at}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="flex items-center gap-10 justify-between my-8">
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
                            <div className="flex items-center gap-5">
                                {hasAnyPermission(["report pdm create"]) && (
                                    <Link
                                        href={route("tire-description.create")}
                                    >
                                        <button className="mt-4 px-4 py-2 bg-green-600 rounded-md hover:bg-green-700">
                                            <i className="fa-solid fa-circle-plus"></i>{" "}
                                            Add
                                        </button>
                                    </Link>
                                )}
                                <Link href="#">
                                    <button className="mt-4 px-4 py-2 bg-blue-600 rounded-md hover:bg-blue-700">
                                        <i className="fa-solid fa-pen"></i> Edit
                                    </button>
                                </Link>
                                <Link>
                                    <button className="mt-4 px-4 py-2 bg-red-600 rounded-md hover:bg-red-700">
                                        <i className="fa-solid fa-trash"></i>{" "}
                                        Delete
                                    </button>
                                </Link>
                                <Link>
                                    <button className="mt-4 px-4 py-2 bg-yellow-600 rounded-md hover:bg-yellow-700">
                                        <i className="fa-solid fa-circle-xmark"></i>{" "}
                                        Close
                                    </button>
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </Container>
        </DashboardLayout>
    );
}

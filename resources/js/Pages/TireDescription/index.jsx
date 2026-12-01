import Container from "@/Components/Container";
import DashboardLayout from "@/Layouts/DashboardLayout";
import AddFormReportPdm from "@/Pages/ReportPdm/TechKonstruksi/AddFormReportPdm";
import hasAnyPermission from "@/Utils/Permissions";
import { Link, useForm } from "@inertiajs/react";
import { useState } from "react";

export default function Index() {
    // const [showAddForm, setShowAddForm] = useState(false);
    // const [selectedId, setSelectedId] = useState("");
    // const { data, setData, get } = useForm({
    //     search: filters.search || "",
    // });

    // const handleSearch = (e) => {
    //     e.preventDefault();
    //     get(route("report-pdm.index") + `?search=${data.search}`);
    // };

    return (
        <DashboardLayout>
            <Container>
                <div className="bg-gray-800 p-6 text-white rounded-xl shadow-lg">
                    <h1 className="text-xl font-semibold mb-4">
                        List Tire Description
                    </h1>

                    <div>
                        <form className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
                            <div className="flex items-center gap-4">
                                <label className="inline-flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        className="rounded border-gray-600 bg-gray-700"
                                    />
                                    <span> <i class="fa-solid fa-user-gear"></i> One Stage</span>
                                </label>
                                <label className="inline-flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        className="rounded border-gray-600 bg-gray-700"
                                    />
                                    <span> <i class="fa-solid fa-users-gear"></i> Two Stage</span>
                                </label>
                            </div>
                            <div className="flex w-full sm:w-auto">
                                <input
                                    type="text"
                                    placeholder="Cari Spesifikasi..."
                                    className="min-w-0 flex-1 px-4 py-2 rounded-md bg-gray-700 border border-gray-600 focus:outline-none sm:w-64 sm:flex-none"
                                    // value={data.search}
                                    // onChange={(e) =>
                                    //     setData("search", e.target.value)
                                    // }
                                />
                                <button
                                    className="ml-2 px-4 py-2 bg-blue-600 rounded-md hover:bg-blue-700"
                                    type="submit"
                                >
                                    <i class="fa-solid fa-magnifying-glass"></i> Cari
                                </button>
                            </div>
                        </form>
                    </div>
                    <div className="w-full overflow-auto">
                        <table className="min-w-full text-sm text-left">
                            <thead className="bg-gray-700 text-gray-300">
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
                            <tbody>
                                {/* {reportPdms.map((value, index) => (
                                    <tr
                                        key={value.id}
                                        className={`cursor-pointer ${
                                            selectedId === value.id
                                                ? "bg-gray-500 text-white"
                                                : "bg-gray-600 text-gray-300 hover:bg-gray-500"
                                        }`}
                                        onClick={() =>
                                            setSelectedId(
                                                selectedId === value.id
                                                    ? ""
                                                    : value.id,
                                            )
                                        }
                                    >
                                        <td className="p-3 whitespace-nowrap">
                                            {value.code}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.status}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pattern}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.konstruksi}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pic_konstruksi}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.tgl_kirim_konstruksi_human}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pic_masterspec}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.tgl_done_masterspec_human}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.approve_masterspec_human}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pic_wip_material}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.tgl_done_material_human}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pic_wip_curing_and_building}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {
                                                value.tgl_done_curing_and_building_human
                                            }
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.tgl_done_bop_release_human}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.pic_ekspedisi}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.tgl_ekspedisi}
                                        </td>
                                        <td className="p-3 whitespace-nowrap">
                                            {value.berat_gt}
                                        </td>
                                    </tr>
                                ))}
                                {reportPdms.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="p-3 text-red-400"
                                        >
                                            Data Code {filters.search} kosong.
                                        </td>
                                    </tr>
                                )} */}
                            </tbody>
                        </table>
                    </div>
                    <div className="flex items-center gap-10 justify-between mt-4">
                        <div className="flex items-center gap-2 mt-4">
                            <label htmlFor="total-size">Total : </label>
                            <input
                                id="total-size"
                                type="text"
                                placeholder="Total Size"
                                className="w-32 px-3 py-2 rounded-md bg-gray-700 border border-gray-600 focus:outline-none"
                            />
                        </div>
                        <div className="flex items-center gap-5">
                            {hasAnyPermission(["report pdm create"]) && (
                            <button
                                // onClick={() => setShowAddForm(true)}
                                className="mt-4 px-4 py-2 bg-green-600 rounded-md hover:bg-green-700"
                            >
                                <i class="fa-solid fa-circle-plus"></i> Add
                            </button>
                            )}
                            <button className="mt-4 ml-2 px-4 py-2 bg-blue-600 rounded-md hover:bg-blue-700">
                                <i class="fa-solid fa-pen"></i> Edit
                            </button>
                            <button className="mt-4 ml-2 px-4 py-2 bg-red-600 rounded-md hover:bg-red-700">
                                <i class="fa-solid fa-trash"></i> Delete
                            </button>
                            <button className="mt-4 ml-2 px-4 py-2 bg-yellow-600 rounded-md hover:bg-yellow-700">
                                <i class="fa-solid fa-circle-xmark"></i> Close
                            </button>
                        </div>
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

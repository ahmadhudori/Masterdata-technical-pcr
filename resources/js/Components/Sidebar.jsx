import hasAnyPermission from "@/Utils/Permissions";
import { Link, usePage } from "@inertiajs/react";
import { useEffect, useState } from "react";

// function to animate dropdowns
function AnimatedDropdown({ open, children, className = "" }) {
    return (
        <div
            className={`grid overflow-hidden transition-all duration-300 ease-in-out ${
                open
                    ? "grid-rows-[1fr] opacity-100"
                    : "grid-rows-[0fr] opacity-0"
            }`}
        >
            <div className={`min-h-0 overflow-hidden ${className}`}>
                {children}
            </div>
        </div>
    );
}

export default function Sidebar({ open }) {
    const { auth, reqNewUsers } = usePage().props;
    const [openDropdown, setOpenDropdown] = useState(false);
    const [openDropdownMaster, setOpenDropdownMaster] = useState(false);
    const [openMasterspec, setOpenMasterspec] = useState(false);
    const [openRunProgram, setOpenRunProgram] = useState(false);
    const [openInputMaterial, setOpenInputMaterial] = useState(false);
    const [openWip, setOpenWip] = useState(false);
    const [openPrintWipMaterial, setOpenPrintWipMaterial] = useState(false);
    const [openPrintWipBuilding, setOpenPrintWipBuilding] = useState(false);
    const [openPrintWipCuring, setOpenPrintWipCuring] = useState(false);
    const [openOrder, setOpenOrder] = useState(false);
    const [requestNewUsers, setRequestNewUsers] = useState(
        reqNewUsers.filter((req) => req.approved === 0).length,
    );

    useEffect(() => {
        window.Echo.channel("dashboard-users").listen(
            ".approval.updated",
            (event) => {
                // console.log(event);
                setRequestNewUsers(event.pending);
            },
        );

        return () => {
            window.Echo.leave("dashboard-users");
        };
    }, []);

    return (
        <aside
            className={`bg-gray-800 text-white transition duration-300 ${open ? " w-64 p-4" : "w-0 overflow-hidden"}`}
        >
            <h1 className="text-xl font-bold mb-6">Technical PCR</h1>

            <div className="overflow-y-auto h-full pb-11">
                <nav className="space-y-2">
                    <Link
                        href={route("dashboard")}
                        className={`block hover:bg-gray-700 p-2 rounded ${route().current("dashboard") ? "bg-gray-700" : ""}`}
                    >
                        Control Board
                    </Link>

                    <div
                        className={`block hover:bg-gray-700 rounded ${openDropdownMaster ? "bg-gray-700" : ""}`}
                    >
                        <button
                            type="button"
                            onClick={() => {
                                const nextOpen = !openDropdownMaster;
                                setOpenDropdownMaster(nextOpen);
                                if (!nextOpen) {
                                    setOpenMasterspec(false);
                                    setOpenRunProgram(false);
                                    setOpenInputMaterial(false);
                                    setOpenWip(false);
                                    setOpenPrintWipMaterial(false);
                                    setOpenPrintWipBuilding(false);
                                    setOpenPrintWipCuring(false);
                                    setOpenOrder(false);
                                }
                            }}
                            className="flex w-full items-center justify-between font-semibold p-2"
                        >
                            <span>Master</span>
                            <span aria-hidden="true" className="text-blue-100">
                                {openDropdownMaster ? (
                                    <i className="fa-solid fa-caret-down"></i>
                                ) : (
                                    <i className="fa-solid fa-caret-right"></i>
                                )}
                            </span>
                        </button>
                        {/* {openDropdownMaster && (
                            <div className="ml-2 mt-2 space-y-1 border-l-2 border-gray-600 pl-2">
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextOpen = !openMasterspec;
                                            setOpenMasterspec(nextOpen);
                                            if (!nextOpen) {
                                                setOpenRunProgram(false);
                                                setOpenInputMaterial(false);
                                            }
                                        }}
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>Masterspec</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openMasterspec ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openMasterspec && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            <div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenRunProgram(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between p-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>Run Program</span>
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-blue-100"
                                                    >
                                                        {openRunProgram ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                {openRunProgram && (
                                                    <div className="ml-3 border-l border-gray-500 pl-2">
                                                        {[
                                                            "One stage",
                                                            "Two Stage",
                                                        ].map((stage) => (
                                                            <Link
                                                                key={stage}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Spec"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block p-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {stage}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenInputMaterial(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between p-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>Input Material</span>
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-blue-100"
                                                    >
                                                        {openInputMaterial ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                {openInputMaterial && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            {
                                                                name: "Tire Description",
                                                                route: "tire-description.index",
                                                            },
                                                            {
                                                                name: "Miscellaneous",
                                                                route: "miscellaneous.index",
                                                            },
                                                            {
                                                                name: "Mold",
                                                                route: "mold.index",
                                                            },
                                                            {
                                                                name: "Labeling",
                                                                route: "labeling.index",
                                                            },
                                                            {
                                                                name: "Marking",
                                                                route: "marking.index",
                                                            },
                                                            {
                                                                name: "Container Type",
                                                                route: "container-type.index",
                                                            },
                                                            {
                                                                name: "N2",
                                                                route: "n2.index",
                                                            },
                                                            {
                                                                name: "Center Deck",
                                                                route: "center-deck.index",
                                                            },
                                                            {
                                                                name: "Side Ring",
                                                                route: "side-ring.index",
                                                            },
                                                            {
                                                                name: "Bladder",
                                                                route: "bladder.index",
                                                            },
                                                            {
                                                                name: "Serial",
                                                                route: "serial.index",
                                                            },
                                                            {
                                                                name: "Endurance",
                                                                route: "endurance.index",
                                                            },
                                                            {
                                                                name: "Die Number Tread",
                                                                route: "die-number-tread.index",
                                                            },
                                                            {
                                                                name: "Tread (T)",
                                                                route: "tread.index",
                                                            },
                                                            {
                                                                name: "Die Number Sidewall",
                                                                route: "die-number-sidewall.index",
                                                            },
                                                            {
                                                                name: "Sidewall (S)",
                                                                route: "sidewall.index",
                                                            },
                                                            {
                                                                name: "Finish Bead (D)",
                                                                route: "finish-bead.index",
                                                            },
                                                            {
                                                                name: "Jointless (E)",
                                                                route: "jointless.index",
                                                            },
                                                            {
                                                                name: "Raw Material (U)",
                                                                route: "raw-material.index",
                                                            },
                                                            {
                                                                name: "High Speed",
                                                                route: "high-speed.index",
                                                            },
                                                            {
                                                                name: "Treatment (J, Y)",
                                                                route: "treatment.index",
                                                            },
                                                            {
                                                                name: "Steel Belt (K)",
                                                                route: "steel-belt.index",
                                                            },
                                                            {
                                                                name: "Tubeless (O)",
                                                                route: "tubeless.index",
                                                            },
                                                            {
                                                                name: "Apex (Q)",
                                                                route: "apex.index",
                                                            },
                                                            {
                                                                name: "Bead Forming (R)",
                                                                route: "bead-forming.index",
                                                            },
                                                            {
                                                                name: "Ply Assy (C)",
                                                                route: "ply-assy.index",
                                                            },
                                                            {
                                                                name: "BEC Assy (G)",
                                                                route: "bec-assy.index",
                                                            },
                                                            {
                                                                name: "Sidewall Assy (HN)",
                                                                route: "sidewall-assy.index",
                                                            },
                                                            {
                                                                name: "Chafer Assy (I)",
                                                                route: "chafer-assy.index",
                                                            },
                                                            {
                                                                name: "Finish Chafer (L)",
                                                                route: "finish-chafer.index",
                                                            },
                                                            {
                                                                name: "Bias Cutting (V)",
                                                                route: "bias-cutting.index",
                                                            },
                                                            {
                                                                name: "Compound (Z)",
                                                                route: "compound.index",
                                                            },
                                                        ].map((item) => (
                                                            <Link
                                                                key={item.name}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Spec"
                                                                        ? route(
                                                                              "tire-description.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block rounded p-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•']"
                                                            >
                                                                {item.name}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextOpen = !openWip;
                                            setOpenWip(nextOpen);
                                            if (!nextOpen) {
                                                setOpenPrintWipMaterial(false);
                                                setOpenPrintWipBuilding(false);
                                                setOpenPrintWipCuring(false);
                                            }
                                        }}
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>WIP</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openWip ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openWip && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipMaterial(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Material
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipMaterial
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipMaterial && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Toping Calender",
                                                            "Steel Calender",
                                                            "Tubeless Calender",
                                                            "Tread Extruder",
                                                            "Sidewall Extruder",
                                                            "Ply cutter",
                                                            "Steel Cutter",
                                                            "Jointless",
                                                            "Bead Gromet",
                                                            "Bead Finish",
                                                            "Bead Finish Single",
                                                            "Chaffer Assy",
                                                            "Sidewall Assy",
                                                            "BEC Assy",
                                                            "Ply Assy",
                                                            "Apex",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipBuilding(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Building
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipBuilding
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipBuilding && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Building One Stage",
                                                            "Building Two Stage First",
                                                            "Building Two Stage Second",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipCuring(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Curing
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipCuring
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipCuring && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Curing",
                                                            "Bladder",
                                                            "Buffing",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setOpenOrder((isOpen) => !isOpen)
                                        }
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>Order</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openOrder ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openOrder && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            {[
                                                "Die Tread",
                                                "Die Sidewall",
                                                "Die Apex",
                                                "Order Material",
                                            ].map((item) => (
                                                <Link
                                                    key={item}
                                                    href={
                                                        auth.user.roles[0]
                                                            .name ===
                                                        "Tech Material"
                                                            ? route(
                                                                  "report-pdm.index",
                                                              )
                                                            : "#"
                                                    }
                                                    className="block rounded px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•']"
                                                >
                                                    {item}
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )} */}

                        <AnimatedDropdown open={openDropdownMaster}>
                            <div className="ml-2 mt-2 space-y-1 border-l-2 border-gray-600 pl-2">
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextOpen = !openMasterspec;
                                            setOpenMasterspec(nextOpen);
                                            if (!nextOpen) {
                                                setOpenRunProgram(false);
                                                setOpenInputMaterial(false);
                                            }
                                        }}
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>Masterspec</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openMasterspec ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openMasterspec && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            <div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenRunProgram(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between p-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>Run Program</span>
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-blue-100"
                                                    >
                                                        {openRunProgram ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                {openRunProgram && (
                                                    <div className="ml-3 border-l border-gray-500 pl-2">
                                                        {[
                                                            "One stage",
                                                            "Two Stage",
                                                        ].map((stage) => (
                                                            <Link
                                                                key={stage}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Spec"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block p-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {stage}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenInputMaterial(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between p-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>Input Material</span>
                                                    <span
                                                        aria-hidden="true"
                                                        className="text-blue-100"
                                                    >
                                                        {openInputMaterial ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                {openInputMaterial && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            {
                                                                name: "Tire Description",
                                                                route: "tire-description.index",
                                                            },
                                                            {
                                                                name: "Miscellaneous",
                                                                route: "miscellaneous.index",
                                                            },
                                                            {
                                                                name: "Mold",
                                                                route: "mold.index",
                                                            },
                                                            {
                                                                name: "Labeling",
                                                                route: "labeling.index",
                                                            },
                                                            {
                                                                name: "Marking",
                                                                route: "marking.index",
                                                            },
                                                            {
                                                                name: "Container Type",
                                                                route: "container-type.index",
                                                            },
                                                            {
                                                                name: "N2",
                                                                route: "n2.index",
                                                            },
                                                            {
                                                                name: "Center Deck",
                                                                route: "center-deck.index",
                                                            },
                                                            {
                                                                name: "Side Ring",
                                                                route: "side-ring.index",
                                                            },
                                                            {
                                                                name: "Bladder",
                                                                route: "bladder.index",
                                                            },
                                                            {
                                                                name: "Serial",
                                                                route: "serial.index",
                                                            },
                                                            {
                                                                name: "Endurance",
                                                                route: "endurance.index",
                                                            },
                                                            {
                                                                name: "Die Number Tread",
                                                                route: "die-number-tread.index",
                                                            },
                                                            {
                                                                name: "Tread (T)",
                                                                route: "tread.index",
                                                            },
                                                            {
                                                                name: "Die Number Sidewall",
                                                                route: "die-number-sidewall.index",
                                                            },
                                                            {
                                                                name: "Sidewall (S)",
                                                                route: "sidewall.index",
                                                            },
                                                            {
                                                                name: "Finish Bead (D)",
                                                                route: "finish-bead.index",
                                                            },
                                                            {
                                                                name: "Jointless (E)",
                                                                route: "jointless.index",
                                                            },
                                                            {
                                                                name: "Raw Material (U)",
                                                                route: "raw-material.index",
                                                            },
                                                            {
                                                                name: "High Speed",
                                                                route: "high-speed.index",
                                                            },
                                                            {
                                                                name: "Treatment (J, Y)",
                                                                route: "treatment.index",
                                                            },
                                                            {
                                                                name: "Steel Belt (K)",
                                                                route: "steel-belt.index",
                                                            },
                                                            {
                                                                name: "Tubeless (O)",
                                                                route: "tubeless.index",
                                                            },
                                                            {
                                                                name: "Apex (Q)",
                                                                route: "apex.index",
                                                            },
                                                            {
                                                                name: "Bead Forming (R)",
                                                                route: "bead-forming.index",
                                                            },
                                                            {
                                                                name: "Ply Assy (C)",
                                                                route: "ply-assy.index",
                                                            },
                                                            {
                                                                name: "BEC Assy (G)",
                                                                route: "bec-assy.index",
                                                            },
                                                            {
                                                                name: "Sidewall Assy (HN)",
                                                                route: "sidewall-assy.index",
                                                            },
                                                            {
                                                                name: "Chafer Assy (I)",
                                                                route: "chafer-assy.index",
                                                            },
                                                            {
                                                                name: "Finish Chafer (L)",
                                                                route: "finish-chafer.index",
                                                            },
                                                            {
                                                                name: "Bias Cutting (V)",
                                                                route: "bias-cutting.index",
                                                            },
                                                            {
                                                                name: "Compound (Z)",
                                                                route: "compound.index",
                                                            },
                                                        ].map((item) => (
                                                            <Link
                                                                key={item.name}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Spec"
                                                                        ? route(
                                                                              "tire-description.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block rounded p-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•']"
                                                            >
                                                                {item.name}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextOpen = !openWip;
                                            setOpenWip(nextOpen);
                                            if (!nextOpen) {
                                                setOpenPrintWipMaterial(false);
                                                setOpenPrintWipBuilding(false);
                                                setOpenPrintWipCuring(false);
                                            }
                                        }}
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>WIP</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openWip ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openWip && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipMaterial(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Material
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipMaterial
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipMaterial && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Toping Calender",
                                                            "Steel Calender",
                                                            "Tubeless Calender",
                                                            "Tread Extruder",
                                                            "Sidewall Extruder",
                                                            "Ply cutter",
                                                            "Steel Cutter",
                                                            "Jointless",
                                                            "Bead Gromet",
                                                            "Bead Finish",
                                                            "Bead Finish Single",
                                                            "Chaffer Assy",
                                                            "Sidewall Assy",
                                                            "BEC Assy",
                                                            "Ply Assy",
                                                            "Apex",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipBuilding(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Building
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipBuilding
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipBuilding && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Building One Stage",
                                                            "Building Two Stage First",
                                                            "Building Two Stage Second",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenPrintWipCuring(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>
                                                        Print WIP Curing
                                                    </span>
                                                    <span aria-hidden="true">
                                                        {openPrintWipCuring
                                                            ? "v"
                                                            : ">"}
                                                    </span>
                                                </button>
                                                {openPrintWipCuring && (
                                                    <div className="ml-3 max-h-[50vh] overflow-y-auto border-l border-gray-500 pl-2">
                                                        {[
                                                            "Curing",
                                                            "Bladder",
                                                            "Buffing",
                                                        ].map((item) => (
                                                            <Link
                                                                key={item}
                                                                href={
                                                                    auth.user
                                                                        .roles[0]
                                                                        .name ===
                                                                    "Tech Konstruksi"
                                                                        ? route(
                                                                              "report-pdm.index",
                                                                          )
                                                                        : "#"
                                                                }
                                                                className="block px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white rounded before:content-['•'] before:mr-2 before:text-gray-400"
                                                            >
                                                                {item}
                                                            </Link>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setOpenOrder((isOpen) => !isOpen)
                                        }
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>Order</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openOrder ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    {openOrder && (
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            {[
                                                "Die Tread",
                                                "Die Sidewall",
                                                "Die Apex",
                                                "Order Material",
                                            ].map((item) => (
                                                <Link
                                                    key={item}
                                                    href={
                                                        auth.user.roles[0]
                                                            .name ===
                                                        "Tech Material"
                                                            ? route(
                                                                  "report-pdm.index",
                                                              )
                                                            : "#"
                                                    }
                                                    className="block rounded px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•']"
                                                >
                                                    {item}
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </AnimatedDropdown>
                    </div>

                    <Link
                        href={route("Analytic")}
                        className={`block hover:bg-gray-700 p-2 rounded ${route().current("Analytic") ? "bg-gray-700" : ""}`}
                    >
                        Analytic
                    </Link>
                    <Link
                        href="#"
                        className="block hover:bg-gray-700 p-2 rounded"
                    >
                        Contoh
                    </Link>
                    {/* <Link href="#" className="block hover:bg-gray-700 p-2 rounded">
						Master Tabel
					</Link> */}

                    <Link
                        href="#"
                        className="block hover:bg-gray-700 p-2 rounded"
                    >
                        Order PR Technical
                    </Link>
                    <Link
                        href="#"
                        className="block hover:bg-gray-700 p-2 rounded"
                    >
                        Order EJO Technical
                    </Link>
                    <div
                        className={`block hover:bg-gray-700 rounded ${openDropdown ? "bg-gray-700" : route().current("report-pdm.*") ? "bg-gray-700" : ""}`}
                    >
                        <button
                            type="button"
                            onClick={() => setOpenDropdown((isOpen) => !isOpen)}
                            className="flex w-full items-center justify-between font-semibold p-2"
                        >
                            <span>Report PDM</span>
                            <span aria-hidden="true" className="text-blue-100">
                                {openDropdown ? (
                                    <i className="fa-solid fa-caret-down"></i>
                                ) : (
                                    <i className="fa-solid fa-caret-right"></i>
                                )}
                            </span>
                        </button>
                        {openDropdown && (
                            <div className="ml-2 mt-2 space-y-1 border-l-2 border-gray-600 pl-2">
                                <div className="bottom-0 left-0 bg-gray-700 hover:bg-gray-600 shadow-md rounded">
                                    <Link
                                        href={
                                            auth.user.roles[0].name ===
                                            "Tech Spec"
                                                ? route("report-pdm.index")
                                                : "#"
                                        }
                                        className="block px-3 py-2 before:content-['•'] before:mr-2 before:text-gray-400"
                                    >
                                        Tech Spec
                                    </Link>
                                </div>
                                <div className="bottom-0 left-0 bg-gray-700 hover:bg-gray-600 shadow-md rounded">
                                    <Link
                                        href={
                                            auth.user.roles[0].name ===
                                            "Tech Konstruksi"
                                                ? route("report-pdm.index")
                                                : "#"
                                        }
                                        className="block px-3 py-2 before:content-['•'] before:mr-2 before:text-gray-400"
                                    >
                                        Tech Konstruksi
                                    </Link>
                                </div>
                                <div className="bottom-0 left-0 bg-gray-700 hover:bg-gray-600 shadow-md rounded">
                                    <Link
                                        href={
                                            auth.user.roles[0].name ===
                                            "Tech Material"
                                                ? route("report-pdm.index")
                                                : "#"
                                        }
                                        className="block px-3 py-2 before:content-['•'] before:mr-2 before:text-gray-400"
                                    >
                                        Tech Material
                                    </Link>
                                </div>
                                <div className="bottom-0 left-0 bg-gray-700 hover:bg-gray-600 shadow-md rounded">
                                    <Link
                                        href={
                                            auth.user.roles[0].name ===
                                            "Tech Curing & Building"
                                                ? route("report-pdm.index")
                                                : "#"
                                        }
                                        className="block px-3 py-2 before:content-['•'] before:mr-2 before:text-gray-400"
                                    >
                                        Tech Curing/Building
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                    <a
                        href="#"
                        className="block hover:bg-gray-700 p-2 rounded mt-2"
                    >
                        Start Produksi
                    </a>
                    {hasAnyPermission(["permissions index"]) && (
                        <Link
                            href={route("permissions.index")}
                            className={`block hover:bg-gray-700 p-2 mt-2 rounded ${route().current("permissions.index") ? "bg-gray-700" : ""}`}
                        >
                            Permission
                        </Link>
                    )}
                    {hasAnyPermission(["roles index"]) && (
                        <Link
                            href={route("roles.index")}
                            className={`block hover:bg-gray-700 p-2 mt-2 rounded ${route().current("roles.index") ? "bg-gray-700" : ""}`}
                        >
                            Roles
                        </Link>
                    )}
                    {hasAnyPermission(["users index"]) && (
                        <Link
                            href={route("users.index")}
                            className={`block hover:bg-gray-700 p-2 mt-2 rounded ${route().current("users.index") ? "bg-gray-700" : ""}`}
                        >
                            Users
                        </Link>
                    )}
                    <Link
                        href={route("request-new-users.list")}
                        className={`block hover:bg-gray-700 p-2 mt-2 rounded ${route().current("request-new-users.*") ? "bg-gray-700" : ""}`}
                    >
                        <div className="flex items-center justify-between">
                            <button type="button">Request New User</button>
                            <span className="p-1 bg-red-600 w-5 h-5 text-xs font-bold rounded-full flex justify-center items-center">
                                {requestNewUsers}
                            </span>
                        </div>
                    </Link>
                </nav>
            </div>
        </aside>
    );
}

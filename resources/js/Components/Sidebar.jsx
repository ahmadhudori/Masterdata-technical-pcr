import hasAnyPermission from "@/Utils/Permissions";
import { Link, usePage } from "@inertiajs/react";
import { useEffect, useRef, useState } from "react";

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
    const { auth, reqNewUsers, pendingReqNewUsersCount } = usePage().props;
    const [openDropdown, setOpenDropdown] = useState(false);
    const [openDropdownMaster, setOpenDropdownMaster] = useState(false);
    const [openMasterspec, setOpenMasterspec] = useState(false);
    const [openRunProgram, setOpenRunProgram] = useState(false);
    const [openInputMaterial, setOpenInputMaterial] = useState(false);
    const [openWip, setOpenWip] = useState(false);
    const [openRpmRs, setOpenRpmRs] = useState(false);
    const [openPrintWipMaterial, setOpenPrintWipMaterial] = useState(false);
    const [openPrintWipBuilding, setOpenPrintWipBuilding] = useState(false);
    const [openPrintWipCuring, setOpenPrintWipCuring] = useState(false);
    const [openOrder, setOpenOrder] = useState(false);
    const [openMasterlist, setOpenMasterlist] = useState(false);
    const [requestNewUsers, setRequestNewUsers] = useState(() =>
        typeof pendingReqNewUsersCount === "number"
            ? pendingReqNewUsersCount
            : (reqNewUsers || []).filter((req) => !req.approved).length,
    );

    useEffect(() => {
        setRequestNewUsers(
            typeof pendingReqNewUsersCount === "number"
                ? pendingReqNewUsersCount
                : (reqNewUsers || []).filter((req) => !req.approved).length,
        );
    }, [pendingReqNewUsersCount, reqNewUsers]);

    useEffect(() => {
        if (!window.Echo) return;

        const channel = window.Echo.channel("dashboard-users");
        const handler = (event) => {
            if (typeof event?.pending === "number") {
                setRequestNewUsers(event.pending);
            }
        };

        channel.listen(".approval.updated", handler);

        return () => {
            channel.stopListening(".approval.updated", handler);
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
                        <i className="fa-solid fa-chalkboard"></i> Control Board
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
                                    setOpenRpmRs(false);
                                    setOpenPrintWipMaterial(false);
                                    setOpenPrintWipBuilding(false);
                                    setOpenPrintWipCuring(false);
                                    setOpenOrder(false);
                                    setOpenMasterlist(false);
                                }
                            }}
                            className="flex w-full items-center justify-between font-semibold p-2"
                        >
                            <span>
                                {" "}
                                <i className="fa-solid fa-database"></i> Master
                            </span>
                            <span aria-hidden="true" className="text-blue-100">
                                {openDropdownMaster ? (
                                    <i className="fa-solid fa-caret-down"></i>
                                ) : (
                                    <i className="fa-solid fa-caret-right"></i>
                                )}
                            </span>
                        </button>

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
                                    <AnimatedDropdown open={openMasterspec}>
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
                                                <AnimatedDropdown
                                                    open={openRunProgram}
                                                >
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
                                                </AnimatedDropdown>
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
                                                <AnimatedDropdown
                                                    open={openInputMaterial}
                                                >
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
                                                        ].map((item) => {
                                                            const canAccess =
                                                                auth.user
                                                                    ?.roles?.[0]
                                                                    ?.name ===
                                                                "Tech Spec";
                                                            const hasRoute =
                                                                canAccess &&
                                                                route().has(
                                                                    item.route,
                                                                );
                                                            const targetHref =
                                                                hasRoute
                                                                    ? route(
                                                                          item.route,
                                                                      )
                                                                    : "#";
                                                            const isActive =
                                                                hasRoute &&
                                                                route().current(
                                                                    item.route,
                                                                );

                                                            return (
                                                                <Link
                                                                    key={
                                                                        item.name
                                                                    }
                                                                    href={
                                                                        targetHref
                                                                    }
                                                                    className={`block rounded p-2 text-sm hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•'] ${
                                                                        isActive
                                                                            ? "bg-gray-600 text-white font-semibold"
                                                                            : "text-gray-300"
                                                                    }`}
                                                                >
                                                                    {item.name}
                                                                </Link>
                                                            );
                                                        })}
                                                    </div>
                                                </AnimatedDropdown>
                                            </div>
                                        </div>
                                    </AnimatedDropdown>
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const nextOpen = !openWip;
                                            setOpenWip(nextOpen);
                                            if (!nextOpen) {
                                                setOpenRpmRs(false);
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
                                    <AnimatedDropdown open={openWip}>
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            <div className="relative">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setOpenRpmRs(
                                                            (isOpen) => !isOpen,
                                                        )
                                                    }
                                                    className="flex items-center justify-between px-3 py-2 hover:bg-gray-600 rounded w-full"
                                                >
                                                    <span>RPM dan RS</span>
                                                    <span aria-hidden="true">
                                                        {openRpmRs ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                               <AnimatedDropdown open={openRpmRs}>
                                                    <div className="ml-3 border-l border-gray-500 pl-2">
                                                        {[
                                                            {
                                                                name: "RPM & RS Tread",
                                                                route: "order-die-tread-rpm.index",
                                                                pattern: "order-die-tread-rpm.*",
                                                            },
                                                            {
                                                                name: "RPM & RS Sidewall",
                                                                route: null,
                                                                pattern: null,
                                                            },
                                                        ].map((item) => {
                                                            const hasRoute = Boolean(item.route) && route().has(item.route);
                                                            const targetHref = hasRoute ? route(item.route) : "#";
                                                            const isActive =
                                                                hasRoute &&
                                                                route().current(item.pattern || item.route);

                                                            return (
                                                                <Link
                                                                    key={item.name}
                                                                    href={targetHref}
                                                                    className={`block rounded px-3 py-2 text-sm hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•'] ${
                                                                        isActive
                                                                            ? "bg-gray-600 text-white font-semibold"
                                                                            : "text-gray-300"
                                                                    }`}
                                                                >
                                                                    {item.name}
                                                                </Link>
                                                            );
                                                        })}
                                                    </div>
                                                </AnimatedDropdown>
                                            </div>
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
                                                        {openPrintWipMaterial ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                <AnimatedDropdown
                                                    open={openPrintWipMaterial}
                                                >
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
                                                </AnimatedDropdown>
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
                                                        {openPrintWipBuilding ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                <AnimatedDropdown
                                                    open={openPrintWipBuilding}
                                                >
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
                                                </AnimatedDropdown>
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
                                                        {openPrintWipCuring ? (
                                                            <i className="fa-solid fa-caret-down"></i>
                                                        ) : (
                                                            <i className="fa-solid fa-caret-right"></i>
                                                        )}
                                                    </span>
                                                </button>
                                                <AnimatedDropdown
                                                    open={openPrintWipCuring}
                                                >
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
                                                </AnimatedDropdown>
                                            </div>
                                        </div>
                                    </AnimatedDropdown>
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
                                    <AnimatedDropdown open={openOrder}>
                                    <div className="ml-3 border-l border-gray-500 pl-2">
                                        {[
                                            {
                                                name: "Die Tread",
                                                route: "order-die-tread.index",
                                            },
                                            {
                                                name: "Die Sidewall",
                                                route: "order-die-sidewall.index",
                                            },
                                            {
                                                name: "Die Apex",
                                                route: "order-die-apex.index",
                                            },
                                            {
                                                name: "Order Material",
                                                route: "order-die-material.index",
                                            },
                                        ].map((item) => {
                                            const canAccess = auth.user?.roles?.[0]?.name === "Tech Spec";
                                            const hasRoute = canAccess && route().has(item.route);
                                            const targetHref = hasRoute ? route(item.route) : "#";
                                            const isActive = hasRoute && route().current(item.route);

                                            return (
                                                <Link
                                                    key={item.name}
                                                    href={targetHref}
                                                    className={`block rounded px-3 py-2 text-sm hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•'] ${
                                                        isActive
                                                            ? "bg-gray-600 text-white font-semibold"
                                                            : "text-gray-300"
                                                    }`}
                                                >
                                                    {item.name}
                                                </Link>
                                            );
                                        })}
                                    </div>
                                </AnimatedDropdown>
                                </div>
                                <div className="bg-gray-700 shadow-md rounded relative">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setOpenMasterlist(
                                                (isOpen) => !isOpen,
                                            )
                                        }
                                        className="w-full text-left p-2 hover:bg-gray-600 rounded flex items-center justify-between"
                                    >
                                        <span>Masterlist</span>
                                        <span
                                            aria-hidden="true"
                                            className="text-blue-100"
                                        >
                                            {openMasterlist ? (
                                                <i className="fa-solid fa-caret-down"></i>
                                            ) : (
                                                <i className="fa-solid fa-caret-right"></i>
                                            )}
                                        </span>
                                    </button>
                                    <AnimatedDropdown open={openMasterlist}>
                                        <div className="ml-3 border-l border-gray-500 pl-2">
                                            {[
                                                "Masterlist All Product",
                                                "Masterlist Tread",
                                                "Masterlist Sidewall",
                                                "Masterlist Curing",
                                                "Masterlist Start Produksi",
                                                "Masterlist Marking Tread",
                                            ].map((item) => (
                                                <Link
                                                    key={item}
                                                    href="#"
                                                    className="block rounded px-3 py-2 text-sm text-gray-300 hover:bg-gray-600 hover:text-white before:mr-2 before:text-gray-400 before:content-['•']"
                                                >
                                                    {item}
                                                </Link>
                                            ))}
                                        </div>
                                    </AnimatedDropdown>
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
                    {hasAnyPermission(["safety control board index"]) && (
                        <Link
                            href={route("safety-control-board.index")}
                            className={`block hover:bg-gray-700 p-2 rounded ${route().current("safety-control-board.*") ? "bg-gray-700" : ""}`}
                        >
                            Safety Control Board
                        </Link>
                    )}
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
                            <span>PDM</span>
                            <span aria-hidden="true" className="text-blue-100">
                                {openDropdown ? (
                                    <i className="fa-solid fa-caret-down"></i>
                                ) : (
                                    <i className="fa-solid fa-caret-right"></i>
                                )}
                            </span>
                        </button>
                        <AnimatedDropdown open={openDropdown}>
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
                        </AnimatedDropdown>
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
                            Report
                        </Link>
                    )}
                    {auth.user?.roles?.some(
                        (role) => role.name === "Tech Spec",
                    ) && (
                        <Link
                            href={route("request-new-users.list")}
                            className={`block hover:bg-gray-700 p-2 mt-2 rounded ${route().current("request-new-users.*") ? "bg-gray-700" : ""}`}
                        >
                            <div className="flex items-center justify-between">
                                <span>Request New User</span>
                                {requestNewUsers > 0 && (
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-red-600 p-1 text-xs font-bold">
                                        {requestNewUsers}
                                    </span>
                                )}
                            </div>
                        </Link>
                    )}
                </nav>
            </div>
        </aside>
    );
}

import React, { useState } from 'react';
import { formatDieNoPrint, isDte3Machine, STD_ROW_KEYS } from './rpmUtils';

export default function ExtrudingSpecSheet({ viewModel, rpm }) {
    const [logoFailed, setLogoFailed] = useState(false);

    if (!viewModel || !rpm) return null;

    const isDte3 = isDte3Machine(rpm.machine);
    const title = isDte3 ? 'TREAD EXTRUDING SPEC' : 'TREAD EXTRUDING SPECIFICATION';
    const tolCw = rpm.crown_width_tol !== '' ? rpm.crown_width_tol : '3';
    const tolTw = rpm.total_width_tol !== '' ? rpm.total_width_tol : '3';
    const dieNoPrint = formatDieNoPrint(viewModel.die_no_raw, rpm.die_no_prefix);
    const codeNoTread = rpm.code_no_tread || viewModel.code_no_tread || '';

    return (
        <div className={`ext-sheet ${isDte3 ? 'layout-dte3' : 'layout-standard'}`}>
            <div className="ext-outer-frame">
                {/* 1. HEADER UTAMA */}
                <table className="ext-header-tbl">
                    <tbody>
                        <tr>
                            <td className="hdr-logo">
                                {!logoFailed ? (
                                    <img
                                        src="/images/gt_logo.png"
                                        alt="GT Logo"
                                        className="brand-logo-img"
                                        onError={() => setLogoFailed(true)}
                                    />
                                ) : (
                                    <svg viewBox="0 0 64 36" className="brand-logo-img" xmlns="http://www.w3.org/2000/svg">
                                        <text
                                            x="32"
                                            y="25"
                                            textAnchor="middle"
                                            fontFamily="Georgia, Times New Roman, serif"
                                            fontSize="22"
                                            fontWeight="bold"
                                            fontStyle="italic"
                                            fill="#111"
                                        >
                                            GT
                                        </text>
                                    </svg>
                                )}
                            </td>
                            <td className="hdr-title">{title}</td>
                            <td
                                className="hdr-barcode"
                                dangerouslySetInnerHTML={{ __html: viewModel.barcode_svg || '' }}
                            />
                            <td className="hdr-code">{codeNoTread}</td>
                        </tr>
                    </tbody>
                </table>

                {/* 2. BLOK ATAS: TABEL SPEC, RPM, & PROFIL */}
                <div className="ext-inner-pad">
                    {!isDte3 ? (
                        <>
                            {/* FORMAT STANDAR: KTE 1, 2, 3 & DTE 1, 2, 4 */}
                            <div className="ext-top-grid">
                                <table className="ext-tbl ext-left-std">
                                    <colgroup>
                                        <col style={{ width: '46%' }} />
                                        <col style={{ width: '19%' }} />
                                        <col style={{ width: '21%' }} />
                                        <col style={{ width: '14%' }} />
                                    </colgroup>
                                    <tbody>
                                        <tr>
                                            <td className="lbl">DIE NUMBER</td>
                                            <td colSpan={3} className="val-merged center bold">{dieNoPrint}</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">CROWN WIDTH</td>
                                            <td className="val-num right bold">{viewModel.crown_width_str}</td>
                                            <td className="val-tol center bold">± {tolCw}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">TOTAL WIDTH</td>
                                            <td className="val-num right bold">{viewModel.total_width_str}</td>
                                            <td className="val-tol center bold">± {tolTw}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">CAMERA 1</td>
                                            <td className="val-num right bold">{rpm.camera1_val}</td>
                                            <td className="val-tol center bold">{rpm.camera1_tol !== '' ? `± ${rpm.camera1_tol}` : ''}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">CAMERA 2</td>
                                            <td className="val-num right bold">{rpm.camera2_val}</td>
                                            <td className="val-tol center bold">{rpm.camera2_tol !== '' ? `± ${rpm.camera2_tol}` : ''}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">RUNNING SCALE 1</td>
                                            <td className="val-num right bold">{rpm.rs1_val}</td>
                                            <td className="val-tol center bold">{rpm.rs1_tol !== '' ? `± ${rpm.rs1_tol}` : ''}</td>
                                            <td className="val-unit center bold">gr</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">RUNNING SCALE 2</td>
                                            <td className="val-num right bold">{rpm.rs2_val}</td>
                                            <td className="val-tol center bold">{rpm.rs2_tol !== '' ? `± ${rpm.rs2_tol}` : ''}</td>
                                            <td className="val-unit center bold">gr</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">LENGTH</td>
                                            <td className="val-num right bold">{viewModel.length_str}</td>
                                            <td className="val-tol center bold">± {rpm.length_tol_std !== '' ? rpm.length_tol_std : '3'}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">UNDER/S WIDTH</td>
                                            <td className="val-num right bold">{rpm.unders_width_val}</td>
                                            <td className="val-tol center bold">{rpm.unders_width_tol !== '' ? `± ${rpm.unders_width_tol}` : ''}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                        <tr>
                                            <td className="lbl">UNDER/S GAUGE</td>
                                            <td className="val-num right bold">{rpm.unders_gauge_val}</td>
                                            <td className="val-tol center bold">{rpm.unders_gauge_tol !== '' ? `± ${rpm.unders_gauge_tol}` : ''}</td>
                                            <td className="val-unit center bold">mm</td>
                                        </tr>
                                    </tbody>
                                </table>

                                <table className="ext-tbl ext-right-std">
                                    <colgroup>
                                        <col style={{ width: '29%' }} />
                                        <col style={{ width: '17%' }} />
                                        <col style={{ width: '13%' }} />
                                        <col style={{ width: '13%' }} />
                                        <col style={{ width: '15%' }} />
                                        <col style={{ width: '13%' }} />
                                    </colgroup>
                                    <tbody>
                                        <tr className="no-inner-b">
                                            <td colSpan={2} className="lbl center bold hdr-big">PREFORMER</td>
                                            <td colSpan={4} className="val center bold hdr-big">{viewModel.preformer}</td>
                                        </tr>
                                        <tr className="no-inner-t">
                                            <td colSpan={2} className="lbl center bold hdr-big">MESIN</td>
                                            <td colSpan={4} className="val center bold hdr-big">{rpm.machine}</td>
                                        </tr>
                                        <tr className="sub-hdr">
                                            <td className="center bold">ITEM</td>
                                            <td className="center bold">COMP'P</td>
                                            <td colSpan={2} className="center bold">SPEED</td>
                                            <td className="center bold">TOL</td>
                                            <td className="center bold">Unit</td>
                                        </tr>
                                        {STD_ROW_KEYS.map((rk) => {
                                            const r = rpm.std_rows?.[rk] || {};
                                            return (
                                                <tr key={rk}>
                                                    <td className="lbl-sm">{r.label || ''}</td>
                                                    <td className="center bold">{r.comp || ''}</td>
                                                    <td className="spd-1 center bold">{r.s1 || ''}</td>
                                                    <td className="spd-2 center bold">{r.s2 || ''}</td>
                                                    <td className="center bold">{r.tol || ''}</td>
                                                    <td className="center bold">{r.unit || ''}</td>
                                                </tr>
                                            );
                                        })}
                                        <tr>
                                            <td className="lbl-sm">SET. COUNTER</td>
                                            <td className="center" />
                                            <td colSpan={2} className="center bold">{rpm.set_counter_val}</td>
                                            <td className="center" />
                                            <td className="center bold">{rpm.set_counter_unit}</td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>

                            <div className="ext-subbar std-subbar">
                                <div className="subbar-left">
                                    <span className="u-title">TREAD PROFILE :</span>
                                </div>
                                <div className="subbar-mid">
                                    <div className="tc-label">TYPE COMPOUND :</div>
                                    <div className="tc-val">{rpm.type_compound}</div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* FORMAT KHUSUS: DTE 3 */}
                            <div className="ext-top-grid">
                                <div className="dte3-left-wrap">
                                    <table className="ext-tbl ext-left-dte3">
                                        <colgroup>
                                            <col style={{ width: '45%' }} />
                                            <col style={{ width: '55%' }} />
                                        </colgroup>
                                        <tbody>
                                            <tr>
                                                <td className="lbl center">MESIN NO.</td>
                                                <td className="val center bold">{rpm.machine}</td>
                                            </tr>
                                            <tr>
                                                <td className="lbl center">DIE NO.</td>
                                                <td className="val center bold">{dieNoPrint}</td>
                                            </tr>
                                            <tr>
                                                <td className="lbl center">PREFORMER</td>
                                                <td className="val center bold">{viewModel.preformer}</td>
                                            </tr>
                                            <tr>
                                                <td className="val-sm">
                                                    Run Sc1 : <span className="bold">{rpm.rs1_val}</span>
                                                    {rpm.rs1_val !== '' ? ' Kg' : ''}
                                                    {rpm.rs1_tol !== '' ? ` ± ${rpm.rs1_tol} gr` : ''}
                                                </td>
                                                <td className="val-sm">
                                                    Run Sc2 : <span className="bold">{rpm.rs2_val}</span>
                                                    {rpm.rs2_val !== '' ? ' Kg' : ''}
                                                    {rpm.rs2_tol !== '' ? ` ± ${rpm.rs2_tol} gr` : ''}
                                                </td>
                                            </tr>
                                            <tr>
                                                <td className="lbl center">TREAD LENGTH</td>
                                                <td className="val">
                                                    <div className="flex-val">
                                                        <span className="bold">{viewModel.length_str}</span>
                                                        <span>±</span>
                                                        <span className="bold">{rpm.length_tol_dte3 !== '' ? rpm.length_tol_dte3 : '5'}</span>
                                                        <span className="bold">mm</span>
                                                    </div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td className="lbl center">TREAD WEIGHT</td>
                                                <td className="val">
                                                    <div className="flex-val">
                                                        <span className="bold">{viewModel.weight_str} Kg</span>
                                                        <span>±</span>
                                                        <span className="bold">{rpm.weight_tol_gr}</span>
                                                        <span className="bold">gr</span>
                                                    </div>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td className="val-sm">
                                                    CAMERA1 : <span className="bold">{rpm.camera1_val}</span>
                                                    {rpm.camera1_tol !== '' ? ` ± ${rpm.camera1_tol} mm` : ''}
                                                </td>
                                                <td className="val-sm">
                                                    CAMERA2 : <span className="bold">{rpm.camera2_val}</span>
                                                    {rpm.camera2_tol !== '' ? ` ± ${rpm.camera2_tol} mm` : ''}
                                                </td>
                                            </tr>
                                        </tbody>
                                    </table>

                                    <table className="ext-tbl ext-cement-tbl">
                                        <colgroup>
                                            <col style={{ width: '36%' }} />
                                            <col style={{ width: '36%' }} />
                                            <col style={{ width: '28%' }} />
                                        </colgroup>
                                        <tbody>
                                            <tr className="sub-hdr">
                                                <td className="center bold">ITEM</td>
                                                <td className="center bold">CEMENT</td>
                                                <td className="center bold">SET</td>
                                            </tr>
                                            <tr>
                                                <td className="center bold">SHOULDER</td>
                                                <td className="center bold">{rpm.cement_shoulder_code}</td>
                                                <td className="center bold">{rpm.cement_shoulder_set}</td>
                                            </tr>
                                            <tr>
                                                <td className="center bold">SPLICE</td>
                                                <td className="center bold">{rpm.cement_splice_code}</td>
                                                <td className="center bold">{rpm.cement_splice_set}</td>
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>

                                <div className="dte3-right-wrap">
                                    <table className="ext-tbl ext-right-dte3">
                                        <colgroup>
                                            <col style={{ width: '14%' }} />
                                            <col style={{ width: '13%' }} />
                                            <col style={{ width: '14%' }} />
                                            <col style={{ width: '13%' }} />
                                            <col style={{ width: '13%' }} />
                                            <col style={{ width: '16.5%' }} />
                                            <col style={{ width: '16.5%' }} />
                                        </colgroup>
                                        <tbody>
                                            <tr className="sub-hdr">
                                                <td className="center bold">MESIN</td>
                                                <td className="center bold xs">UPPER</td>
                                                <td className="center bold xs">MIDDLE</td>
                                                <td className="center bold xs">LOWER</td>
                                                <td rowSpan={2} className="center bold xs">
                                                    LINE<br />SPEED
                                                </td>
                                                <td colSpan={2} className="center bold xs">SETTING LENGTH</td>
                                            </tr>
                                            <tr className="sub-hdr">
                                                <td className="center" />
                                                <td className="center bold">{rpm.dte3_comp?.upper || ''}</td>
                                                <td className="center bold">{rpm.dte3_comp?.middle || ''}</td>
                                                <td className="center bold">{rpm.dte3_comp?.lower || ''}</td>
                                                <td className="center bold xxs">BOOKING</td>
                                                <td className="center bold xxs">SKIVER</td>
                                            </tr>
                                            <tr>
                                                <td className="center bold">DTE 1</td>
                                                <td /><td /><td /><td /><td /><td />
                                            </tr>
                                            <tr>
                                                <td className="center bold">DTE 2</td>
                                                <td /><td /><td /><td /><td /><td />
                                            </tr>
                                            <tr>
                                                <td className="center bold">DTE 3</td>
                                                <td className="center bold">{rpm.dte3_speed?.upper || ''}</td>
                                                <td className="center bold">{rpm.dte3_speed?.middle || ''}</td>
                                                <td className="center bold">{rpm.dte3_speed?.lower || ''}</td>
                                                <td className="center bold">{rpm.dte3_speed?.line_speed || ''}</td>
                                                <td className="center bold">{rpm.dte3_speed?.booking || ''}</td>
                                                <td className="center bold">{rpm.dte3_speed?.skiver || ''}</td>
                                            </tr>
                                            <tr>
                                                <td className="center bold">DTE 4</td>
                                                <td /><td /><td /><td /><td /><td />
                                            </tr>
                                            <tr>
                                                <td className="center bold">TOL.</td>
                                                <td className="center bold">{rpm.dte3_tol?.upper || ''}</td>
                                                <td className="center bold">{rpm.dte3_tol?.middle || ''}</td>
                                                <td className="center bold">{rpm.dte3_tol?.lower || ''}</td>
                                                <td className="center bold">{rpm.dte3_tol?.line_speed || ''}</td>
                                                <td className="center bold">{rpm.dte3_tol?.booking || ''}</td>
                                                <td className="center bold">{rpm.dte3_tol?.skiver || ''}</td>
                                            </tr>
                                            <tr>
                                                <td className="center bold">UNIT</td>
                                                <td className="center bold">rpm</td>
                                                <td className="center bold">rpm</td>
                                                <td className="center bold">rpm</td>
                                                <td className="center bold">mpm</td>
                                                <td className="center bold">mm</td>
                                                <td className="center bold">mm</td>
                                            </tr>
                                        </tbody>
                                    </table>

                                    <div className="dte3-type-comp">
                                        <span className="bold">TYPE COMPOUND :</span>&nbsp;&nbsp;
                                        <span className="bold">{rpm.type_compound}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="ext-subbar dte3-subbar">
                                <span className="u-title">TREAD PROFILE :</span>
                            </div>
                        </>
                    )}

                    {/* 3. KOTAK TOLERANCE REMARK + SVG PROFIL TREAD */}
                    <div className="ext-profile-box">
                        <div className="ext-tol-remark">
                            <div className="tol-lbl">Tolerance Remark:</div>
                            <div className="tol-lines">
                                <div>
                                    Crown Width = {viewModel.crown_width_str} ± {tolCw} ; Total Width = {viewModel.total_width_str} ± {tolTw} ;
                                </div>
                                <div>
                                    Tread Thickness &lt; 10 mm = ± 0.3 ; Tread Thickness &gt;= 10 mm = ± 0.5
                                </div>
                            </div>
                        </div>
                        <div
                            className="ext-profile-svg-wrap"
                            dangerouslySetInnerHTML={{ __html: viewModel.profile_svg || '' }}
                        />
                    </div>
                </div>

                {/* 4. AREA MARKING + PENGGARIS REAL 1:1 MM */}
                <div
                    className="ext-marking-wrap"
                    dangerouslySetInnerHTML={{ __html: viewModel.marking_svg || '' }}
                />

                {/* 5. REMARK BAWAH */}
                <div className="ext-remark-pad">
                    <div className={`ext-remark-box ${isDte3 ? 'remark-bordered' : 'remark-plain'}`}>
                        <div className="remark-lbl">REMARK{isDte3 ? '' : ':'}</div>
                        <div className="remark-val">{rpm.remark}</div>
                    </div>
                </div>

                {/* 6. FOOTER: SPEC NO., ISSUED DATE, APPROVED, ENGINEER */}
                <div className={`ext-footer-row ${isDte3 ? 'footer-dte3' : 'footer-std'}`}>
                    <table className="ext-meta-tbl">
                        <colgroup>
                            <col style={{ width: isDte3 ? '30%' : '31%' }} />
                            <col style={{ width: isDte3 ? '70%' : '69%' }} />
                        </colgroup>
                        <tbody>
                            <tr>
                                <td className="center bold">Spec No.</td>
                                <td className={`${isDte3 ? 'center' : 'left-pad'} bold`}>{rpm.spec_no}</td>
                            </tr>
                            <tr>
                                <td className="center bold">Issued Date</td>
                                <td className={`${isDte3 ? 'center' : 'left-pad'} bold`}>{rpm.issued_date}</td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="ext-sign-wrap">
                        <table className="ext-sign-tbl">
                            <thead>
                                <tr>
                                    <th>APPROVED</th>
                                    <th>ENGINEER</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td className="sign-cell">{rpm.approved_name}</td>
                                    <td className="sign-cell">{rpm.engineer_name}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                {isDte3 && (
                    <div className="dte3-bottom-strip">
                        <div className="dte3-form-code">{rpm.form_code}</div>
                    </div>
                )}
            </div>

            {!isDte3 && rpm.form_code !== '' && (
                <div className="form-code-outside">{rpm.form_code}</div>
            )}
        </div>
    );
}
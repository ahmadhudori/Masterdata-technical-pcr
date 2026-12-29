import Swal from 'sweetalert2';

export const MACHINES = ['KTE1', 'KTE2', 'KTE3', 'DTE1', 'DTE2', 'DTE3', 'DTE4'];

export const TYPE_COMPOUND_OPTIONS = [
    '(CB) Carbon Black',
    '(S) Silica',
    '(HS) High Silica',
];

export const STD_ROW_KEYS = [
    'conveyor',
    'upper',
    'middle1',
    'middle2',
    'lower',
    'cal_ext',
    'calender',
];

export const RPM_ROUTES = {
    treadIndex: '/oder-die/tread',
    index: '/oder-die/tread-rpm',
    listSpecs: '/oder-die/tread-rpm/specs',
    showSpec: (specId) => `/oder-die/tread-rpm/specs/${specId}`,
    livePreview: '/oder-die/tread-rpm/live-preview',
    save: '/oder-die/tread-rpm/save',
    destroy: (id) => `/oder-die/tread-rpm/${id}`,
};

export function normalizeMachine(machine, fallback = 'KTE2') {
    const clean = String(machine || '').replace(/\s+/g, '').toUpperCase();
    return MACHINES.includes(clean) ? clean : fallback;
}

export function isDte3Machine(machine) {
    return normalizeMachine(machine) === 'DTE3';
}

/** Hitung toleransi 3% dalam gram, dibulatkan ke kelipatan 10 gr terdekat */
export function calcTol3PctGr(valueKg) {
    const raw = parseFloat(String(valueKg || '').replace(',', '.'));
    if (Number.isNaN(raw) || raw <= 0) return null;
    return Math.round((raw * 1000 * 0.03) / 10) * 10;
}

export function formatDieNoPrint(dieNoRaw, prefix) {
    const raw = String(dieNoRaw || '').trim();
    const pfx = String(prefix || '').trim();
    if (!raw) return '';
    if (pfx && !raw.toLowerCase().startsWith(pfx.toLowerCase())) {
        return `${pfx}${raw}`;
    }
    return raw;
}

export const Toast = Swal.mixin({
    toast: true,
    position: 'bottom-end',
    showConfirmButton: false,
    timer: 2600,
    timerProgressBar: true,
});

export function notifySuccess(title, text = '') {
    return Toast.fire({ icon: 'success', title, text });
}

export function notifyError(title, text = '') {
    return Toast.fire({ icon: 'error', title, text });
}
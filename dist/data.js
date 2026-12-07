import { STATIONS } from '../assets/data/stations.js';
export async function loadStations() {
    return STATIONS.filter(isValidStation);
}
function isValidStation(s) {
    if (typeof s !== 'object' || s === null)
        return false;
    const st = s;
    const okString = (v) => typeof v === 'string' && v.length > 0;
    if (!okString(st.name) || !okString(st.stream) || !okString(st.logo) || !okString(st.img))
        return false;
    if (st.lang !== 'si' && st.lang !== 'ta' && st.lang !== 'en')
        return false;
    try {
        const url = new URL(st.stream);
        if (url.protocol !== 'https:')
            return false;
    }
    catch {
        return false;
    }
    return true;
}

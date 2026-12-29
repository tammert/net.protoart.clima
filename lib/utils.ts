
/**
 * Converts the given input into a boolean value based on specific criteria.
 * The method returns `true` if the input explicitly matches any of the following:
 * - `true` (boolean)
 * - `'true'` (string)
 * - `'on'` (string)
 * - `'1'` (string)
 * - `1` (number)
 * For any other input, the method returns `false`.
 *
 * @param {unknown} value The value to be converted to a boolean.
 * @return {boolean} The boolean representation of the input value.
 */
export function toBoolean(value: unknown): boolean {
    return value === true ||
        value === 'true' ||
        value === 'on' ||
        value === '1' ||
        value === 1;
}

export function boolToOnOff(value: boolean): string {
    return value ? "on" : "off";
}

// Firmware 3.6.2+ lets the owner password-protect the module's web page AND HTTP API.
// Live-probed on 3.6.5: the API accepts 'Authorization: Basic base64(":" + password)'
// on read and write paths and ignores the username half, so one password field suffices.
export function basicAuthHeader(password: unknown): string | undefined {
    if (typeof password !== 'string' || password === '') {
        return undefined;
    }
    return `Basic ${Buffer.from(':' + password).toString('base64')}`;
}

// tinp names which temperature input the unit controls against. Published as an enum, so
// only observed vendor values may reach setCapabilityValue: an id outside the declared
// values THROWS, and the poll-level catch would mark the whole device unavailable.
// shortcut: unknown values publish null (card shows unknown, raw value logged), upgrade
// when the vendor publishes the full value set.
const TINP_VALUES = ['internal', 'wireless', 'external', 'external_api'] as const;
export type TinpValue = typeof TINP_VALUES[number];

export function toTinpEnumValue(tinp: unknown): TinpValue | null {
    return TINP_VALUES.includes(tinp as TinpValue) ? (tinp as TinpValue) : null;
}

// A driver claims a discovered model like `HW_MHI_XY_ATA_WIFI` by its word prefix;
// MHI must exclude MHI_XY models - they belong to their own driver. Air-to-air (ATA) only.
const MODEL_CLAIMS: { [brand: string]: { prefix: string; not?: string[] } } = {
    lg:     { prefix: 'LG_' },
    me:     { prefix: 'ME_' },
    mhi:    { prefix: 'MHI_', not: ['MHI_XY_'] },
    mhi_xy: { prefix: 'MHI_XY_' },
    pana:   { prefix: 'PANA_' },
    daikin: { prefix: 'DAIKIN_S21_' },
};

export function modelMatchesBrand(brand: string, model: string): boolean {
    const claim = MODEL_CLAIMS[brand] ?? { prefix: brand.toUpperCase() + '_' };
    const id = model.replace(/^HW_/, '');
    return id.startsWith(claim.prefix)
        && !(claim.not ?? []).some(p => id.startsWith(p))
        && id.split('_').includes('ATA');
}

// Pairing list from mDNS discovery results. A result without a txt block (malformed or
// not a ClimateControl module) is skipped: one bad result must not throw and empty the
// whole list.
export function toPairDeviceList(discoveryResults: Record<string, any>, brand: string) {
    return Object.values(discoveryResults)
        .filter((r: any) => r && r.txt && r.txt.friendly_name && r.txt.model)
        .map((r: any) => ({
            name: r.txt.friendly_name,
            data: { id: r.id, model: r.txt.model },
            store: { address: r.address, port: r.port, path: r.txt.path },
        }))
        .filter(device => modelMatchesBrand(brand, device.data.model));
}

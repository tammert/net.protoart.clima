import {boolToOnOff, basicAuthHeader} from "./utils";

// Generic
export interface Sensor {
    thermometer: {
        mac: string,
        name: string,
        batt: number, // battery percentage
        hact: number, // humidity actual
        rssi: number, // signal strength
        tact: number, // temperature actual
        last: number // last seen seconds ago
    };
    external: {
        temperature: number,
        humidity: number,
    }
}

// LG
export type LGOperatingModeEnum = 'auto' | 'cool' | 'dry' | 'heat' | 'fan'
export type LGFanSpeedEnum = 'auto' | 'slow' | 'low' | 'med' | 'high'
export type LGVaneModeEnum = 'default' | '1' | '2' | '3' | '4' | '5' | '6'

export interface LGHeatPump {
    heatmin: number;
    heatmax: number;
    coolmin: number;
    coolmax: number;
    power: boolean;
    mode: LGOperatingModeEnum;
    set_temperature: number;
    tinp: string; // temperature input
    oper: boolean; // operation
    fan: LGFanSpeedEnum;
    vane1: LGVaneModeEnum; // vertical swing, horizontal vane
    vane2: string;
    vane3: string;
    dred: number; // days run?
    // telemetry block per vendor confirmation (LED-Maniac): live firmware serves
    // `op` with lowercase keys — the opdata/CamelCase shape in json/lg.json was beta-era
    op: {
        modelou: number; // model outdoor unit
        modeliu: number; // model indoor unit
        capacity: number;
        tpipein: number; // temperature pipe in
        tpipeout: number; // temperature pipe out
        tpipemid: number; // temperature pipe middle
        oilchgw: boolean; // oil change warning
        defrost: boolean;
        preheat: boolean;
        error_code: number;
        iufanhrsrun: number; // indoor unit fan hours run
        iuhrsrun: number; // indoor unit hours run
    },
    autodry: boolean;
    energy_saving: boolean;
    hswing: boolean; // horizontal swing
    vswing: boolean; // vertical swing
    purifier: boolean;
    humidifier: boolean;
    swirl: boolean;
    actual_temperature: number;
}

export interface LGStatus {
    heatpump: LGHeatPump;
    sensor?: Sensor;
}

// Mitsubishi Electric
export type MitsubishiElectricOperatingModeEnum = 'auto' | 'cool' | 'dry' | 'heat' | 'fan'
export type MitsubishiElectricFanSpeedEnum = 'auto' | 'silent' | 'low' | 'med' | 'high' | 'superhigh'
export type MitsubishiElectricVaneModeEnum = 'auto' | 'swing' | '1' | '2' | '3' | '4' | '5'
export type MitsubishiElectricWideVaneModeEnum = 'auto' | 'swing' | 'maxleft' | 'left' | 'middle' | 'right' | 'maxright'

export interface MitsubishiElectricHeatPump {
    heatmin: number;
    heatmax: number;
    coolmin: number;
    coolmax: number;
    power: boolean;
    mode: MitsubishiElectricOperatingModeEnum;
    set_temperature: number;
    tinp: string; // temperature input
    oper: boolean; // operation
    isee: boolean; // 3D i-see sensor
    optime: number; // operation time
    filter: boolean, // filter need replacement
    defrost: boolean, // defrost active
    hotadjust: boolean, // hot adjust (preheat)
    standby: boolean, // standby
    tout: number; // temperature outside
    pinp: number; // power input
    fault_code: string;
    fan: MitsubishiElectricFanSpeedEnum;
    vane: MitsubishiElectricVaneModeEnum;
    widevane: MitsubishiElectricWideVaneModeEnum;
    tpcns: number; // total power consumption
    actual_temperature: number;
}

export interface MitsubishiElectricStatus {
    heatpump: MitsubishiElectricHeatPump;
    sensor?: Sensor;
}

// Mitsubishi Heavy Industries
export type MitsubishiHeavyIndustriesOperatingModeEnum = 'auto' | 'cool' | 'dry' | 'heat' | 'fan'
export type MitsubishiHeavyIndustriesFanSpeedEnum = 'auto' | '1' | '2' | '3' | '4'
export type MitsubishiHeavyIndustriesVaneModeEnum = 'swing' | '1' | '2' | '3' | '4'
export type MitsubishiHeavyIndustriesWideVaneModeEnum = 'swing' | '1' | '2' | '3' | '4' | '5' | '6' | '7'

export interface MitsubishiHeavyIndustriesHeatPump {
    heatmin: number;
    heatmax: number;
    coolmin: number;
    coolmax: number;
    set_temperature: number;
    tinp: string; // temperature input
    power: boolean;
    mode: MitsubishiHeavyIndustriesOperatingModeEnum;
    fan: MitsubishiHeavyIndustriesFanSpeedEnum;
    vane: MitsubishiHeavyIndustriesVaneModeEnum;
    vanelr: MitsubishiHeavyIndustriesWideVaneModeEnum;
    auto3d: boolean; // 3D auto
    peak_cut: number;
    silent_mode: boolean;
    op: {
        iu_capacity: number;
        ou_eev1: number;
        td: number;
        defrost: boolean; // defrost active
        ou_fan: number; // outdoor fan speed
        protection: string;
        tdsh: number;
        compr_run_time: number;
        iu_run_time: number;
        iu_fan: number;
        set_temperature: number;
        mode: number;
        consumption: number; // kWh since... something
        return_air: number;
        current: number; // current in Amps?
        outdoor: number; // outdoor temperature
        thi_r1: number; // Temperature Heat exchanger Indoor 1
        thi_r3: number; // Temperature Heat exchanger Indoor 2
        thi_r2: number; // Temperature Heat exchanger Indoor 3
        compr_freq: number; // Compressor Frequency
        tho_r1: number; // Temperature Heat exchanger Outdoor 1
    };
    oper: boolean; // operation
    error_code: number;
    actual_temperature: number;
}

export interface MitsubishiHeavyIndustriesStatus {
    heatpump: MitsubishiHeavyIndustriesHeatPump;
    sensor?: Sensor;
}

// Mitsubishi Heavy Industries XY
export type MitsubishiHeavyIndustriesXyOperatingModeEnum = 'auto' | 'cool' | 'dry' | 'heat' | 'fan'
export type MitsubishiHeavyIndustriesXyFanSpeedEnum = 'auto' | '1' | '2' | '3' | '4'
export type MitsubishiHeavyIndustriesXyVaneModeEnum = 'swing' | '1' | '2' | '3' | '4'

export interface MitsubishiHeavyIndustriesXyHeatPump {
    heatmin: number;
    heatmax: number;
    coolmin: number;
    coolmax: number;
    set_temperature: number;
    tinp: string; // temperature input
    power: string | boolean;
    mode: MitsubishiHeavyIndustriesXyOperatingModeEnum;
    fan: MitsubishiHeavyIndustriesXyFanSpeedEnum;
    vane: MitsubishiHeavyIndustriesXyVaneModeEnum;
    actual_temperature: number;
    oper?: boolean;
}

export interface MitsubishiHeavyIndustriesXyStatus {
    heatpump: MitsubishiHeavyIndustriesXyHeatPump;
    sensor?: Sensor;
}

// Panasonic
export type PanasonicOperatingModeEnum = 'auto' | 'cool' | 'dry' | 'heat' | 'fan'
export type PanasonicFanSpeedEnum = 'auto' | 'silent' | 'low' | 'med' | 'high' | 'superhigh'
export type PanasonicVaneModeEnum = 'auto' | 'swing' | '1' | '2' | '3' | '4' | '5'
export type PanasonicWideVaneModeEnum = 'auto' | 'swing' | 'maxleft' | 'left' | 'middle' | 'right' | 'maxright'
export type PanasonicPresetEnum = 'normal' | 'powerful' | 'quiet'

export interface PanasonicHeatPump {
    heatmin: number;
    heatmax: number;
    coolmin: number;
    coolmax: number;
    power: boolean;
    mode: PanasonicOperatingModeEnum;
    set_temperature: number;
    tinp: string; // temperature input
    op: {
        tout: number; // temperature outside
        pinp: number; // power input
        defrost: boolean; // defrost active
    };
    fan: PanasonicFanSpeedEnum;
    vane: PanasonicVaneModeEnum;
    widevane: PanasonicWideVaneModeEnum;
    milddry: boolean;
    nanoex: boolean;
    eco: boolean;
    econavi: boolean;
    preset: PanasonicPresetEnum;
    actual_temperature: number;
}

export interface PanasonicStatus {
    heatpump: PanasonicHeatPump;
    sensor?: Sensor;
}

export interface ApiEndpoints {
    power: string;
    fan_speed?: string;
    set_temperature: string;
    operating_mode?: string;
    vane_mode?: string;
    wide_vane_mode?: string;
    remote_temperature?: string;
    silent_mode?: string;
    auto3d?: string;
    autodry?: string;
    purifier?: string;
    energy_saving?: string;
    hswing?: string;
    vswing?: string;
    milddry?: string;
    nanoex?: string;
    eco?: string;
    econavi?: string;
    preset?: string;
}

// a dead module at a stale IP must not hang the poll loop: every request carries a hard AbortSignal.timeout cap
// 5 s cut off real answers: the module needs several seconds to respond after idle wake
// (observed 3.2 s success next to a >5 s timeout in diagnostics report bfbf88de, Dec 2026)
const REQUEST_TIMEOUT_MS = 15000;


class ApiClient {
    private readonly apiUrl: string;
    private readonly apiEndpoints: ApiEndpoints;
    moduleTemperatureScale: 'C' | 'F' = 'C';
    // set only when a module password is configured; passed to every request below
    private readonly authHeaders?: Record<string, string>

    constructor(private readonly address: string, private readonly port: number, private readonly path: string, private readonly endpoints: ApiEndpoints, password?: string) {
        this.apiUrl = `http://${this.address}:${this.port || 80}${this.path || '/control'}`;
        this.apiEndpoints = this.endpoints;
        const auth = basicAuthHeader(password);
        if (auth) {
            this.authHeaders = { Authorization: auth };
        }
    }

    async getStatus<T>(): Promise<T> {
        try {
            const response = await fetch(this.apiUrl, { headers: this.authHeaders, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const status = await response.json() as T;
            const scale = (status as any)?.sys?.scale;
            switch (scale) {
                case 'C':
                    this.moduleTemperatureScale = 'C';
                    break;
                case 'F': {
                    this.moduleTemperatureScale = 'F';
                    const heatpump = (status as any)?.heatpump;
                    const sensor = (status as any)?.sensor;
                    if (typeof heatpump?.set_temperature === 'number') {
                        heatpump.set_temperature = this.convertTemperature(heatpump.set_temperature, this.moduleTemperatureScale, 'C');
                    }
                    if (typeof heatpump?.actual_temperature === 'number') {
                        heatpump.actual_temperature = this.convertTemperature(heatpump.actual_temperature, this.moduleTemperatureScale, 'C');
                    }
                    if (typeof heatpump?.tout === 'number') {
                        heatpump.tout = this.convertTemperature(heatpump.tout, this.moduleTemperatureScale, 'C');
                    }
                    if (typeof heatpump?.op?.tout === 'number') {
                        heatpump.op.tout = this.convertTemperature(heatpump.op.tout, this.moduleTemperatureScale, 'C');
                    }
                    if (typeof sensor?.thermometer?.tact === 'number') {
                        sensor.thermometer.tact = this.convertTemperature(sensor.thermometer.tact, this.moduleTemperatureScale, 'C');
                    }
                    if (typeof sensor?.external?.temperature === 'number') {
                        sensor.external.temperature = this.convertTemperature(sensor.external.temperature, this.moduleTemperatureScale, 'C');
                    }
                    break;
                }
                default:
                    throw new Error(`unsupported temperature scale: ${String(scale)}`);
            }
            return status;
        } catch (error) {
            throw new Error(`failed to get status: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
    }

    private async setHeatpumpParam(endpointKey: keyof ApiEndpoints, value: string | number | boolean): Promise<boolean> {
        const endpoint = this.apiEndpoints[endpointKey];
        if (!endpoint) {
            throw new Error(`endpoint for ${endpointKey} not defined for this brand`);
        }

        const valStr = typeof value === 'boolean' ? boolToOnOff(value) : value.toString();

        try {
            const url = new URL(this.apiUrl);
            url.searchParams.append('cmd', 'heatpump');
            url.searchParams.append(endpoint, valStr);

            const response = await fetch(url.toString(), { headers: this.authHeaders, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return true;
        } catch (error) {
            throw new Error(`failed to set ${endpointKey}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
    }

    async setPower(powerOn: boolean): Promise<boolean> {
        return this.setHeatpumpParam('power', powerOn);
    }

    async setOperatingMode(mode: any): Promise<boolean> {
        return this.setHeatpumpParam('operating_mode', mode);
    }

    async setTemperature(temperature: number): Promise<boolean> {
        return this.setHeatpumpParam('set_temperature', this.convertTemperature(temperature, 'C', this.moduleTemperatureScale));
    }

    async setFanSpeed(fan_speed: any): Promise<boolean> {
        return this.setHeatpumpParam('fan_speed', fan_speed);
    }

    async setVaneMode(vane_mode: any): Promise<boolean> {
        return this.setHeatpumpParam('vane_mode', vane_mode);
    }

    async setWideVaneMode(wide_vane_mode: any): Promise<boolean> {
        return this.setHeatpumpParam('wide_vane_mode', wide_vane_mode);
    }

    async setRemoteTemperature(temperature: number): Promise<boolean> {
        // This flow card already uses the module's scale.
        return this.setHeatpumpParam('remote_temperature', temperature);
    }

    async setSilentMode(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('silent_mode', enabled);
    }

    async setAuto3d(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('auto3d', enabled);
    }

    async setAutodry(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('autodry', enabled);
    }

    async setPurifier(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('purifier', enabled);
    }

    async setEnergySaving(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('energy_saving', enabled);
    }

    async setHSwing(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('hswing', enabled);
    }

    async setVSwing(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('vswing', enabled);
    }

    async setMildDry(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('milddry', enabled);
    }

    async setNanoEx(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('nanoex', enabled);
    }

    async setEco(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('eco', enabled);
    }

    async setEcoNavi(enabled: boolean): Promise<boolean> {
        return this.setHeatpumpParam('econavi', enabled);
    }

    async setPreset(preset: PanasonicPresetEnum): Promise<boolean> {
        return this.setHeatpumpParam('preset', preset);
    }

    async restart(): Promise<boolean> {
        try {
            const url = new URL(this.apiUrl);
            url.searchParams.append('cmd', 'restart');

            const response = await fetch(url.toString(), { headers: this.authHeaders, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return true;
        } catch (error) {
            throw new Error(`failed to restart: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
    }

    convertTemperature(temperature: number, fromScale: 'C' | 'F', toScale: 'C' | 'F'): number {
        switch (`${fromScale}-${toScale}`) {
            case 'C-C':
            case 'F-F':
                return temperature;
            case 'C-F':
                return temperature * 9 / 5 + 32;
            case 'F-C':
                return (temperature - 32) * 5 / 9;
            default:
                if (fromScale === toScale) {
                    return temperature;
                }
                if (toScale === 'F') {
                    return temperature * 9 / 5 + 32;
                }
                return (temperature - 32) * 5 / 9;
        }
    }

    getTemperatureFromStatus(status: any): number {
        // '-' thermometer name means no sensor is connected (same gate as the humidity/battery
        // path): with no sensor connected its readings are not trustworthy, fall through
        if (status.sensor && status.sensor.thermometer && status.sensor.thermometer.name != '-') {
            // != null, not truthiness: a reading of exactly 0 (°C) is valid and must not be skipped
            if (status.sensor.thermometer.tact != null) {
                return status.sensor.thermometer.tact
            }
        }
        if (status.sensor && status.sensor.external && status.sensor.external.temperature != null) {
            return status.sensor.external.temperature
        }
        return status.heatpump.actual_temperature;
    }
}

export default ApiClient;

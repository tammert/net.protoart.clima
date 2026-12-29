const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const enumValues = {
    daikin_operating_mode: ['auto', 'cool', 'fan', 'dry', 'heat', 'off'],
    daikin_fan_speed: ['auto', 'silent', 'slow', 'low', 'med', 'high', 'superhigh'],
    daikin_vane_mode: ['off', 'swing'],
    daikin_wide_vane_mode: ['off', 'swing'],
    daikin_preset: ['normal', 'powerful', 'quiet', 'comfort'],
    daikin_tinp: ['internal', 'wireless', 'external', 'external_api'],
};

class FakeHomeyDevice {
    constructor() {
        this.homey = {
            setInterval: (fn, ms) => ({ fn, ms }),
            clearInterval: () => {},
        };
        this.store = { address: '127.0.0.1', port: 80, path: '/control' };
        this.settings = { polling_interval: 1, password: '' };
        this.capabilities = [];
        this.writes = [];
        this.listeners = {};
        this.added = [];
        this.removed = [];
        this.errors = [];
    }
    getStoreValue(key) { return this.store[key]; }
    getSetting(key) { return this.settings[key]; }
    getName() { return 'Daikin test'; }
    getData() { return { id: 'daikin-test' }; }
    getCapabilities() { return [...this.capabilities]; }
    log() {}
    error(...args) { this.errors.push(args); }
    registerCapabilityListener(id, listener) { this.listeners[id] = listener; }
    async addCapability(id) {
        if (!this.capabilities.includes(id)) this.capabilities.push(id);
        this.added.push(id);
    }
    async removeCapability(id) {
        this.capabilities = this.capabilities.filter(capability => capability !== id);
        this.removed.push(id);
    }
    async setCapabilityValue(id, value) {
        if (enumValues[id] && value !== null && !enumValues[id].includes(value)) {
            throw new Error(`unknown ${id} value: ${value}`);
        }
        this.writes.push([id, value]);
    }
    async setAvailable() { this.available = true; }
    async setUnavailable(reason) { this.unavailable = reason; }
}

function loadDaikinDevice() {
    const originalLoad = Module._load;
    Module._load = function (request) {
        if (request === 'homey') return { Device: FakeHomeyDevice, env: { NODE_ENV: 'test' } };
        return originalLoad.apply(this, arguments);
    };
    try {
        const basePath = require.resolve('../.homeybuild/lib/baseDevice.js');
        const devicePath = require.resolve('../.homeybuild/drivers/daikin/device.js');
        delete require.cache[basePath];
        delete require.cache[devicePath];
        return require(devicePath);
    } finally {
        Module._load = originalLoad;
    }
}

function completePayload() {
    return {
        heatpump: {
            power: true,
            mode: 'fan_only',
            set_temperature: 22.5,
            tinp: 'external_api',
            fan: 'superhigh',
            vane: 'swing',
            widevane: 'off',
            eco: true,
            streamer: false,
            preset: 'comfort',
            op: { return_air: 21.5, tout: 18, tpipe: 30, compr_freq: 42.5, pinp: 1234 },
            actual_temperature: 20.5,
        },
        sensor: {
            thermometer: { mac: 'sensor', name: 'room', batt: 88, hact: 45, rssi: -50, tact: 19.5, last: 0 },
            external: { temperature: 19, humidity: 46 },
        },
    };
}

async function startDevice(payload) {
    const DaikinDevice = loadDaikinDevice();
    const device = new DaikinDevice();
    const realFetch = globalThis.fetch;
    const requests = [];
    globalThis.fetch = async (url, options) => {
        requests.push({ url: String(url), options });
        return { ok: true, json: async () => payload };
    };
    try {
        await device.onInit();
    } finally {
        globalThis.fetch = realFetch;
    }
    return { device, requests };
}

function writesByCapability(device) {
    return Object.fromEntries(device.writes);
}

test('Daikin start path publishes the complete documented payload and canonical fan mode', async () => {
    const { device, requests } = await startDevice(completePayload());
    assert.strictEqual(requests.length, 1);
    assert.strictEqual(requests[0].url, 'http://127.0.0.1:80/control');
    const writes = writesByCapability(device);
    assert.deepStrictEqual({
        onoff: writes.onoff,
        mode: writes.daikin_operating_mode,
        fan: writes.daikin_fan_speed,
        target: writes.target_temperature,
        room: writes.measure_temperature,
        control: writes['measure_temperature.control'],
        tinp: writes.daikin_tinp,
        vane: writes.daikin_vane_mode,
        widevane: writes.daikin_wide_vane_mode,
        eco: writes.daikin_eco,
        streamer: writes.daikin_streamer,
        preset: writes.daikin_preset,
        returnAir: writes['measure_temperature.return_air'],
        outside: writes['measure_temperature.outside'],
        pipe: writes['measure_temperature.pipe_mid'],
        compressor: writes.daikin_compressor_frequency,
        power: writes.measure_power,
        battery: writes.measure_battery,
        humidity: writes.measure_humidity,
    }, {
        onoff: true,
        mode: 'fan',
        fan: 'superhigh',
        target: 22.5,
        room: 19.5,
        control: 20.5,
        tinp: 'external_api',
        vane: 'swing',
        widevane: 'off',
        eco: true,
        streamer: false,
        preset: 'comfort',
        returnAir: 21.5,
        outside: 18,
        pipe: 30,
        compressor: 42.5,
        power: 1234,
        battery: 88,
        humidity: 45,
    });
    assert.deepStrictEqual(device.removed, []);
    assert.deepStrictEqual(
        device.added.filter(capability => !['measure_battery', 'measure_humidity'].includes(capability)),
        [
            'daikin_operating_mode',
            'daikin_fan_speed',
            'daikin_vane_mode',
            'daikin_wide_vane_mode',
            'daikin_eco',
            'daikin_streamer',
            'daikin_preset',
            'daikin_tinp',
            'daikin_compressor_frequency',
            'measure_temperature.outside',
            'measure_temperature.return_air',
            'measure_temperature.pipe_mid',
            'measure_temperature.control',
            'measure_power',
        ],
    );
    assert.ok(device.listeners.daikin_eco);
    assert.ok(device.listeners.daikin_streamer);
    assert.ok(device.listeners.daikin_preset);
    assert.strictEqual(device.listeners.daikin_tinp, undefined);
    assert.strictEqual(device.apiEndpoints.tinp, undefined);
    assert.strictEqual(device.available, true);
});

test('Daikin capability listeners use the vendor API methods', async () => {
    const { device } = await startDevice(completePayload());
    const calls = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        calls.push(String(url));
        return { ok: true };
    };
    try {
        await device.listeners.daikin_eco(true);
        await device.listeners.daikin_streamer(false);
        await device.listeners.daikin_preset('comfort');
    } finally {
        globalThis.fetch = realFetch;
    }
    assert.deepStrictEqual(calls, [
        'http://127.0.0.1/control?cmd=heatpump&eco=on',
        'http://127.0.0.1/control?cmd=heatpump&streamer=off',
        'http://127.0.0.1/control?cmd=heatpump&preset=comfort',
    ]);
});

test('Daikin start path publishes null for invalid numbers and skips unknown enums', async () => {
    const payload = completePayload();
    payload.heatpump.mode = 'future_mode';
    payload.heatpump.fan = 'future_fan';
    payload.heatpump.vane = 'future_vane';
    payload.heatpump.widevane = 'future_widevane';
    payload.heatpump.preset = 'future_preset';
    payload.heatpump.tinp = 'future_input';
    payload.heatpump.op = { return_air: '21', tout: 0, tpipe: undefined, compr_freq: '42', pinp: false };
    const { device } = await startDevice(payload);
    const writes = writesByCapability(device);
    for (const capability of [
        'daikin_operating_mode',
        'daikin_fan_speed',
        'daikin_vane_mode',
        'daikin_wide_vane_mode',
        'daikin_preset',
    ]) {
        assert.strictEqual(writes[capability], undefined, `${capability} must skip an unknown enum`);
    }
    assert.strictEqual(writes.daikin_tinp, null);
    assert.strictEqual(writes['measure_temperature.return_air'], null);
    assert.strictEqual(writes['measure_temperature.outside'], 0);
    assert.strictEqual(writes['measure_temperature.pipe_mid'], null);
    assert.strictEqual(writes.daikin_compressor_frequency, null);
    assert.strictEqual(writes.measure_power, null);
    assert.strictEqual(device.unavailable, undefined);
});

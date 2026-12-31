// Tests for the pure logic that parses device JSON and filters pairing.
// Run with `npm test` (compiles TypeScript to .homeybuild first).
const { test } = require('node:test');
const assert = require('node:assert');
const { toTinpEnumValue, toBoolean, modelMatchesBrand, toPairDeviceList, basicAuthHeader } = require('../.homeybuild/lib/utils.js');
const ApiClient = require('../.homeybuild/lib/apiClient.js').default;

test('toBoolean accepts only the documented truthy values', () => {
    for (const truthy of [true, 'true', 'on', '1', 1]) {
        assert.strictEqual(toBoolean(truthy), true, `${JSON.stringify(truthy)} should be true`);
    }
    for (const falsy of [false, 'off', '0', 0, '', null, undefined]) {
        assert.strictEqual(toBoolean(falsy), false, `${JSON.stringify(falsy)} should be false`);
    }
});

test('toTinpEnumValue passes the observed vendor values through unchanged', () => {
    for (const value of ['internal', 'wireless', 'external']) {
        assert.strictEqual(toTinpEnumValue(value), value, `${value} should pass through as itself`);
    }
});

test('toTinpEnumValue maps every other input to null (null-guarded enum publish)', () => {
    for (const other of ['wired', 'INTERNAL', '', undefined, null, 42, {}]) {
        assert.strictEqual(toTinpEnumValue(other), null, `${JSON.stringify(other)} should be null`);
    }
});

test('modelMatchesBrand claims its own models and no other brand\'s', () => {
    // brand IDs as set in each drivers/*/driver.ts; model families per the ProtoART
    // knowledge base, incl. the HW_ prefix and version-suffixed variants seen in /json
    const models = {
        lg: ['LG_CNREMO_ATA_WIFI', 'HW_LG_CNREMO_ATA_WIFI'],
        me: ['ME_CN105_ATA_WIFI'],
        mhi: ['MHI_CNS_ATA_WIFI', 'MHI_ATA_WIFI'],
        mhi_xy: ['MHI_XY_ATA_WIFI', 'HW_MHI_XY_ATA_WIFI', 'MHI_XY_ATA_WIFI_V1_1'],
        pana: ['PANA_CNCNT_ATA_WIFI'],
    };
    for (const [brand, own] of Object.entries(models)) {
        for (const model of own) {
            assert.strictEqual(modelMatchesBrand(brand, model), true, `${brand} should claim ${model}`);
        }
        for (const [other, theirs] of Object.entries(models)) {
            if (other === brand) continue;
            for (const model of theirs) {
                assert.strictEqual(modelMatchesBrand(brand, model), false, `${brand} must not claim ${model}`);
            }
        }
    }
    assert.strictEqual(modelMatchesBrand('lg', ''), false);
});

test('modelMatchesBrand only claims air-to-air (ATA) boards', () => {
    assert.strictEqual(modelMatchesBrand('me', 'ME_CN105_ATW_WIFI'), false); // water board
    // XY is only special in the brand position, not anywhere in the model string
    assert.strictEqual(modelMatchesBrand('lg', 'LG_CNREMO_XY_ATA_WIFI'), true);
    // brands missing from the table fall back to a single-token prefix
    assert.strictEqual(modelMatchesBrand('futur', 'FUTUR_BOARD_ATA_WIFI'), true);
});

test('getTemperatureFromStatus keeps 0 C readings and falls back when no sensor', () => {
    const client = new ApiClient('127.0.0.1', 80, '/control', {});
    const status = (sensor, actual) => ({ sensor, heatpump: { actual_temperature: actual } });
    assert.strictEqual(client.getTemperatureFromStatus(status({ thermometer: { tact: 0 } }, 21)), 0);
    assert.strictEqual(client.getTemperatureFromStatus(status({ external: { temperature: 0 } }, 21)), 0);
    assert.strictEqual(client.getTemperatureFromStatus(status({ thermometer: { tact: 19.5 } }, 21)), 19.5);
    assert.strictEqual(client.getTemperatureFromStatus(status(undefined, 21)), 21);
});

test('getTemperatureFromStatus skips readings from a no-sensor (-) thermometer', () => {
    const client = new ApiClient('127.0.0.1', 80, '/control', {});
    const status = (sensor, actual) => ({ sensor, heatpump: { actual_temperature: actual } });
    // The ESP32 modules report the thermometer name '-' when no wireless sensor is
    // connected; whatever sits in tact then (the '-' string or a bogus 0) must not
    // land on the tile: the external probe or the heatpump reading takes over.
    for (const bogus of ['-', 0]) {
        assert.strictEqual(
            client.getTemperatureFromStatus(status({ thermometer: { name: '-', tact: bogus } }, 21)),
            21,
            `tact ${JSON.stringify(bogus)} behind a '-' sensor name must fall back`
        );
    }
    // The external probe is a separate sensor and keeps its own != null gate
    assert.strictEqual(
        client.getTemperatureFromStatus(status({ thermometer: { name: '-', tact: '-' }, external: { temperature: 7 } }, 21)),
        7
    );
    // A named sensor keeps publishing, 0 C included
    assert.strictEqual(
        client.getTemperatureFromStatus(status({ thermometer: { name: 'Clima_D9485B', tact: 0 } }, 21)),
        0
    );
});

test('toPairDeviceList skips malformed mDNS results instead of throwing', () => {
    const results = {
        'dev-1': {
            id: 'dev-1',
            address: '192.168.1.50',
            port: 80,
            txt: { friendly_name: 'Living room', model: 'ME_CN105_ATA_WIFI', path: '/control' },
        },
        'dev-2': { id: 'dev-2' }, // no txt block at all
        'dev-3': { id: 'dev-3', txt: {} }, // txt without identity fields
        'dev-4': null, // degenerate result
        'dev-5': {
            id: 'dev-5',
            address: '192.168.1.51',
            port: 80,
            txt: { friendly_name: 'Office', model: 'LG_CNREMO_ATA_WIFI', path: '/control' },
        }, // other brand: dropped by the brand filter
    };
    const devices = toPairDeviceList(results, 'me');
    assert.strictEqual(devices.length, 1);
    assert.deepStrictEqual(devices[0], {
        name: 'Living room',
        data: { id: 'dev-1', model: 'ME_CN105_ATA_WIFI' },
        store: { address: '192.168.1.50', port: 80, path: '/control' },
    });
    // The brand filter still applies when the list survives
    assert.deepStrictEqual(toPairDeviceList(results, 'lg').map(d => d.data.id), ['dev-5']);
});

test('apiClient uses the built-in fetch with a hard timeout on every request', () => {
    const src = require('node:fs').readFileSync('lib/apiClient.ts', 'utf8');
    assert.ok(!src.includes("from 'node-fetch'"), 'the node-fetch import must be gone');
    const fetchCalls = src.match(/await fetch\(/g) || [];
    const timeouts = src.match(/AbortSignal\.timeout\(REQUEST_TIMEOUT_MS\)/g) || [];
    assert.ok(fetchCalls.length >= 3, `expected at least the 3 device request sites, saw ${fetchCalls.length}`);
    assert.strictEqual(timeouts.length, fetchCalls.length, 'every fetch call site must carry AbortSignal.timeout(REQUEST_TIMEOUT_MS)');
});

test('basicAuthHeader encodes password-only Basic auth and skips when unset', () => {
    // wire format proven live on FW 3.6.5: Basic base64(":" + password), username ignored
    assert.strictEqual(basicAuthHeader('hunter2'), 'Basic ' + Buffer.from(':hunter2').toString('base64'));
    assert.strictEqual(basicAuthHeader(undefined), undefined);
    assert.strictEqual(basicAuthHeader(''), undefined);
    assert.strictEqual(basicAuthHeader(42), undefined);
});

test('ApiClient attaches the Basic header to all three request paths only when a password is set', async () => {
    const calls = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts) => {
        calls.push({ url: String(url), headers: (opts && opts.headers) || {} });
        return { ok: true, json: async () => ({ sys: { scale: 'C' } }) };
    };
    try {
        const authed = new ApiClient('127.0.0.1', 80, '/control', { power: 'power' }, 'hunter2');
        await authed.getStatus();
        await authed.setPower(true);
        await authed.restart();
        const open = new ApiClient('127.0.0.1', 80, '/control', { power: 'power' }, undefined);
        await open.getStatus();
        await open.setPower(true);
        await open.restart();
    } finally {
        globalThis.fetch = realFetch;
    }
    const expected = 'Basic ' + Buffer.from(':hunter2').toString('base64');
    assert.strictEqual(calls.length, 6);
    for (const call of calls.slice(0, 3)) {
        assert.strictEqual(call.headers.Authorization, expected, `password-protected request lost its header: ${call.url}`);
    }
    for (const call of calls.slice(3)) {
        assert.strictEqual(call.headers.Authorization, undefined, `unprotected module must not send a header: ${call.url}`);
    }
});

const withMockFetch = async (implementation, run) => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = implementation;
    try {
        await run();
    } finally {
        globalThis.fetch = realFetch;
    }
};

const fahrenheitStatus = () => ({
    sys: { scale: 'F' },
    heatpump: {
        set_temperature: 68,
        actual_temperature: 69.8,
        tout: 32,
        op: { tout: 41, outdoor: 50, tpipemid: 59 },
        pinp: 123,
    },
    sensor: {
        thermometer: { name: 'sensor', tact: 69.8, hact: 50, batt: 90 },
        external: { temperature: 68, humidity: 40 },
    },
});

test('getStatus converts only scale-dependent Fahrenheit temperatures to Celsius', async () => {
    await withMockFetch(async () => ({
        ok: true,
        json: async () => fahrenheitStatus(),
    }), async () => {
        const client = new ApiClient('127.0.0.1', 80, '/control', {});
        const status = await client.getStatus();
        assert.deepStrictEqual({
            set: status.heatpump.set_temperature,
            actual: status.heatpump.actual_temperature,
            outside: status.heatpump.tout,
            panaOutside: status.heatpump.op.tout,
            mhiOutside: status.heatpump.op.outdoor,
            lgPipe: status.heatpump.op.tpipemid,
            sensor: status.sensor.thermometer.tact,
            external: status.sensor.external.temperature,
            power: status.heatpump.pinp,
            humidity: status.sensor.thermometer.hact,
            battery: status.sensor.thermometer.batt,
            scale: status.sys.scale,
        }, {
            set: 20,
            actual: 21,
            outside: 0,
            panaOutside: 5,
            mhiOutside: 50,
            lgPipe: 59,
            sensor: 21,
            external: 20,
            power: 123,
            humidity: 50,
            battery: 90,
            scale: 'F',
        });
    });
});

test('getStatus leaves Celsius temperatures unchanged', async () => {
    await withMockFetch(async () => ({
        ok: true,
        json: async () => ({
            sys: { scale: 'C' },
            heatpump: { set_temperature: 20, actual_temperature: 21 },
            sensor: { thermometer: { name: 'sensor', tact: 22 } },
        }),
    }), async () => {
        const client = new ApiClient('127.0.0.1', 80, '/control', {});
        const status = await client.getStatus();
        assert.deepStrictEqual({
            set: status.heatpump.set_temperature,
            actual: status.heatpump.actual_temperature,
            sensor: status.sensor.thermometer.tact,
        }, { set: 20, actual: 21, sensor: 22 });
    });
});

test('getStatus rejects missing and unknown temperature scales', async () => {
    for (const payload of [{}, { sys: { scale: 'X' } }]) {
        await withMockFetch(async () => ({
            ok: true,
            json: async () => payload,
        }), async () => {
            const client = new ApiClient('127.0.0.1', 80, '/control', {});
            await assert.rejects(client.getStatus(), /unsupported temperature scale/);
        });
    }
});

test('setTemperature uses the latest module scale', async () => {
    const calls = [];
    const statuses = [{ sys: { scale: 'F' } }, { sys: { scale: 'C' } }];
    await withMockFetch(async (url) => {
        calls.push(String(url));
        if (String(url).includes('cmd=heatpump')) return { ok: true };
        return { ok: true, json: async () => statuses.shift() };
    }, async () => {
        const client = new ApiClient('127.0.0.1', 80, '/control', { set_temperature: 'set_temperature' });
        await client.getStatus();
        assert.strictEqual(client.convertTemperature(68, 'F', 'C'), 20);
        assert.strictEqual(client.convertTemperature(20, 'C', 'F'), 68);
        await client.setTemperature(20);
        await client.getStatus();
        assert.strictEqual(client.convertTemperature(20, 'C', 'C'), 20);
        await client.setTemperature(20);
        assert.deepStrictEqual(
            calls.filter((url) => url.includes('cmd=heatpump')).map((url) => new URL(url).searchParams.get('set_temperature')),
            ['68', '20']
        );
    });
});

test('remote temperature writes use the module scale without conversion', async () => {
    const calls = [];
    await withMockFetch(async (url) => {
        calls.push(String(url));
        if (String(url).includes('cmd=heatpump')) return { ok: true };
        return { ok: true, json: async () => ({ sys: { scale: 'F' } }) };
    }, async () => {
        const client = new ApiClient('127.0.0.1', 80, '/control', { remote_temperature: 'remote_temperature' });
        await client.getStatus();
        await client.setRemoteTemperature(68);
        const write = calls.find((url) => url.includes('remote_temperature'));
        assert.strictEqual(new URL(write).searchParams.get('remote_temperature'), '68');
        // Pin the actual flow-card listener as well as the API method.
        const driverSource = require('node:fs').readFileSync('lib/baseDriver.ts', 'utf8');
        assert.match(driverSource, /await args\.device\.apiClient\.setRemoteTemperature\(args\['remote_temperature'\]\);/);
    });
});

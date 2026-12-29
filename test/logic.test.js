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
    for (const value of ['internal', 'wireless', 'external', 'external_api']) {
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
        daikin: ['DAIKIN_S21_ATA_WIFI', 'HW_DAIKIN_S21_ATA_WIFI', 'DAIKIN_S21_ATA_WIFI_V1_1'],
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

test('Daikin model claim is limited to the documented S21 air-to-air family', () => {
    for (const model of ['DAIKIN_S21_ATA_WIFI', 'HW_DAIKIN_S21_ATA_WIFI', 'DAIKIN_S21_ATA_WIFI_V1_1']) {
        assert.strictEqual(modelMatchesBrand('daikin', model), true, `daikin should claim ${model}`);
    }
    for (const model of ['DAIKIN_S22_ATA_WIFI', 'DAIKIN_ATA_WIFI', 'DAIKIN_S21_ATW_WIFI', 'LG_CNREMO_ATA_WIFI']) {
        assert.strictEqual(modelMatchesBrand('daikin', model), false, `daikin must not claim ${model}`);
    }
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
        return { ok: true, json: async () => ({}) };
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

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ApiClient = require('../.homeybuild/lib/apiClient.js').default;

test('Daikin API client emits the vendor HTTP contract', async () => {
    const endpoints = {
        power: 'power',
        set_temperature: 'set_temperature',
        operating_mode: 'mode',
        fan_speed: 'fan',
        vane_mode: 'vane',
        wide_vane_mode: 'widevane',
        eco: 'eco',
        streamer: 'streamer',
        preset: 'preset',
        tinp: 'tinp',
        remote_temperature: 'remote_temperature',
    };
    const calls = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
        calls.push(String(url));
        return { ok: true };
    };
    try {
        const client = new ApiClient('127.0.0.1', 80, '/control', endpoints);
        await client.setPower(true);
        await client.setTemperature(21.5);
        await client.setOperatingMode('cool');
        await client.setFanSpeed('low');
        await client.setVaneMode('swing');
        await client.setWideVaneMode('off');
        await client.setEco(true);
        await client.setStreamer(false);
        await client.setPreset('comfort');
        await client.setTinp('external_api');
        await client.setRemoteTemperature(20);
        await client.restart();
    } finally {
        globalThis.fetch = realFetch;
    }

    assert.deepStrictEqual(calls, [
        'http://127.0.0.1/control?cmd=heatpump&power=on',
        'http://127.0.0.1/control?cmd=heatpump&set_temperature=21.5',
        'http://127.0.0.1/control?cmd=heatpump&mode=cool',
        'http://127.0.0.1/control?cmd=heatpump&fan=low',
        'http://127.0.0.1/control?cmd=heatpump&vane=swing',
        'http://127.0.0.1/control?cmd=heatpump&widevane=off',
        'http://127.0.0.1/control?cmd=heatpump&eco=on',
        'http://127.0.0.1/control?cmd=heatpump&streamer=off',
        'http://127.0.0.1/control?cmd=heatpump&preset=comfort',
        'http://127.0.0.1/control?cmd=heatpump&tinp=external_api',
        'http://127.0.0.1/control?cmd=heatpump&remote_temperature=20',
        'http://127.0.0.1/control?cmd=restart',
    ]);

    const source = fs.readFileSync('lib/apiClient.ts', 'utf8');
    for (const name of [
        'DaikinOperatingModeEnum',
        'DaikinFanSpeedEnum',
        'DaikinVaneModeEnum',
        'DaikinWideVaneModeEnum',
        'DaikinPresetEnum',
        'DaikinHeatPump',
        'DaikinStatus',
    ]) {
        assert.match(source, new RegExp(`export (type|interface) ${name}\\b`), `missing ${name}`);
    }
    assert.match(source, /setPreset\(preset: PanasonicPresetEnum \| DaikinPresetEnum\)/);
});

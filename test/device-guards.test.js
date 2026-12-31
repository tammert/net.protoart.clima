// Source pins for publish guards that cannot be unit-tested outside the Homey runtime:
// brand device updateStatus bodies and the base device callbacks. Style follows
// test/flow-card-listeners.test.js: regexes over the TypeScript source, copied from the
// shipped text, proven red by mutating the source (see the PR body).
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');

const src = (p) => fs.readFileSync(p, 'utf8');

test('enum publishes go through publishEnum so an unknown firmware value cannot throw', () => {
    const base = src('lib/baseDevice.ts');
    assert.match(base, /publishEnum\(`\$\{this\.brand\}_operating_mode`, status\.heatpump\.mode\)/);
    assert.match(base, /publishEnum\(`\$\{this\.brand\}_fan_speed`, status\.heatpump\.fan\)/);
    // the helper logs and skips instead of letting the throw reach the poll catch
    assert.match(base, /unknown value for \$\{capabilityId\}, skipped/);
    const brands = {
        'drivers/lg/device.ts': [/publishEnum\(`\$\{this\.brand\}_vane_mode`, status\.heatpump\.vane1\)/],
        'drivers/mitsubishi_electric/device.ts': [
            /publishEnum\(`\$\{this\.brand\}_vane_mode`, status\.heatpump\.vane\)/,
            /publishEnum\(`\$\{this\.brand\}_wide_vane_mode`, status\.heatpump\.widevane\)/,
        ],
        'drivers/mitsubishi_heavy_industries/device.ts': [
            /publishEnum\(`\$\{this\.brand\}_vane_mode`, status\.heatpump\.vane\)/,
            /publishEnum\(`\$\{this\.brand\}_wide_vane_mode`, status\.heatpump\.vanelr\)/,
        ],
        'drivers/mitsubishi_heavy_industries_xy/device.ts': [
            /publishEnum\(`\$\{this\.brand\}_vane_mode`, status\.heatpump\.vane\)/,
        ],
        'drivers/panasonic/device.ts': [
            /publishEnum\(`\$\{this\.brand\}_vane_mode`, status\.heatpump\.vane\)/,
            /publishEnum\(`\$\{this\.brand\}_wide_vane_mode`, status\.heatpump\.widevane\)/,
            /publishEnum\(`\$\{this\.brand\}_preset`, status\.heatpump\.preset\)/,
        ],
    };
    for (const [file, patterns] of Object.entries(brands)) {
        const s = src(file);
        for (const re of patterns) {
            assert.match(s, re, `${file}: missing guarded enum publish ${re}`);
        }
    }
});

test('outside-temperature guards match each brand capture behaviour', () => {
    // ME and MHI modules report 0 outside temperature while the unit is off, so the tile
    // is only published when the unit is on or the value is non-zero; Panasonic reports a
    // real value while off (json/pana.json) and publishes unconditionally by design.
    // Fahrenheit normalization must not turn a missing outside reading into a publishable non-zero value.
    assert.match(src('drivers/mitsubishi_electric/device.ts'), /status\.heatpump\.oper \|\| status\.heatpump\.tout != this\.apiClient\.convertTemperature\(0, this\.apiClient\.moduleTemperatureScale, 'C'\)/);
    assert.match(src('drivers/mitsubishi_heavy_industries/device.ts'), /status\.heatpump\.oper \|\| status\.heatpump\.op\.outdoor != 0/);
    assert.doesNotMatch(src('drivers/panasonic/device.ts'), /status\.heatpump\.oper \|\|/);
});

test('all three discovery address events rebind a stale device address', () => {
    const base = src('lib/baseDevice.ts');
    // SDK Device hooks: AddressChanged alone misses the restart/wifi-drop re-finds
    for (const [hook, trigger] of [
        ['onDiscoveryAvailable', 'available'],
        ['onDiscoveryAddressChanged', 'address-changed'],
        ['onDiscoveryLastSeenChanged', 'last-seen-changed'],
    ]) {
        assert.match(base, new RegExp(`async ${hook}\\(discoveryResult: any\\)`), `missing ${hook}`);
        assert.match(base, new RegExp(`await this\\.rebindIfMoved\\(discoveryResult, '${trigger}'\\);`), `${hook} must delegate with trigger '${trigger}'`);
    }
    // the shared handler persists and rebuilds from the discovery result address
    assert.match(base, /await this\.setStoreValue\('address', address\);/);
    assert.match(base, /new ApiClient\(address, port, path, this\.apiEndpoints, this\.getSetting\('password'\)\)/);
    // the v0.13.3 txt guard that discarded address-bearing results is gone (spec C3)
    assert.doesNotMatch(base, /if \(!discoveryResult\.txt\) \{/);
});
test('module password reaches every request path and survives settings changes', () => {
    const api = src('lib/apiClient.ts');
    // all three fetch sites attach the (possibly undefined) auth header object
    const fetches = api.match(/await fetch\(.*/g) || [];
    assert.strictEqual(fetches.length, 3, `expected 3 fetch call sites, saw ${fetches.length}`);
    for (const f of fetches) {
        assert.match(f, /headers: this\.authHeaders/);
        assert.match(f, /AbortSignal\.timeout\(REQUEST_TIMEOUT_MS\)/);
    }
    const base = src('lib/baseDevice.ts');
    // both construction sites (onInit + discovery rebind) keep the password (spec C4)
    const wired = (base.match(/new ApiClient\(address, port, path, this\.apiEndpoints, this\.getSetting\('password'\)\)/g) || []).length;
    assert.strictEqual(wired, 2, 'both ApiClient construction sites must pass getSetting(password)');
    // a settings change rebuilds the client and verifies immediately (spec C5)
    assert.match(base, /changedKeys\.includes\("password"\)/);
    assert.match(base, /new ApiClient\(this\.getStoreValue\('address'\), this\.getStoreValue\('port'\), this\.getStoreValue\('path'\), this\.apiEndpoints, String\(newSettings\["password"\] \?\? ''\)\)/);
    assert.match(base, /throw new Error\(`failed to connect with that password: /);
    assert.match(base, /String\(oldSettings\["password"\] \?\? ''\)\);/);
    // every driver exposes the optional password field (spec C1)
    for (const brand of ['lg', 'mitsubishi_electric', 'mitsubishi_heavy_industries', 'mitsubishi_heavy_industries_xy', 'panasonic']) {
        const settings = JSON.parse(src(`drivers/${brand}/driver.settings.compose.json`));
        const pw = settings.find((s) => s.id === 'password');
        assert.ok(pw && pw.type === 'password', `${brand} must expose a password setting`);
    }
});

test('a single poll timeout cannot mark the device unavailable (3-strike gate)', () => {
    // 15 s request budget: the module wakes from idle slower than the old 5 s cap allowed
    // (diagnostics report bfbf88de: a 3.2 s success next to a >5 s timeout)
    assert.match(src('lib/apiClient.ts'), /const REQUEST_TIMEOUT_MS = 15000;/);
    const base = src('lib/baseDevice.ts');
    // consecutive failures are counted, and only the 3rd marks the device unavailable
    assert.match(base, /private pollFailures = 0;/);
    assert.match(base, /this\.pollFailures \+= 1;/);
    assert.match(base, /if \(this\.pollFailures >= 3\) \{\s*\n\s*await this\.setUnavailable\(/);
    // every failure still lands in the error log with the running count
    assert.match(base, /failed to update status \(\$\{this\.pollFailures\} consecutive\)/);
    // a successful status pass resets the counter right before the device is set available
    assert.match(base, /this\.pollFailures = 0;\s*\n\s*await this\.setAvailable\(\);/);
    // no poll-path catch marks unavailable directly anymore; all delegate to the base gate
    assert.doesNotMatch(base, /this\.error\('failed to update status:', error\);/);
    for (const brand of ['lg', 'mitsubishi_electric', 'mitsubishi_heavy_industries', 'mitsubishi_heavy_industries_xy', 'panasonic']) {
        const s = src(`drivers/${brand}/device.ts`);
        assert.match(s, /await this\.reportPollFailure\(error\);/, `${brand} poll catch must delegate to reportPollFailure`);
        assert.doesNotMatch(s, /setUnavailable/, `${brand} must not call setUnavailable directly`);
    }
});

test('MHI outside-temperature guard suppresses zero and publishes nonzero while off', async () => {
    // The driver classes extend Homey.Device, which is unavailable outside the Homey runtime.
    const Module = require('node:module');
    const originalLoad = Module._load;
    const realFetch = globalThis.fetch;
    Module._load = function (request, parent, isMain) {
        if (request === 'homey') return { Device: class {}, env: { NODE_ENV: 'test' } };
        return originalLoad.call(this, request, parent, isMain);
    };
    const ApiClient = require('../.homeybuild/lib/apiClient.js').default;
    const Device = require('../.homeybuild/drivers/mitsubishi_heavy_industries/device.js');

    const probe = async (scale, outdoor) => {
        const payload = {
            sys: { scale },
            heatpump: {
                oper: false,
                vane: 'auto',
                vanelr: 'swing',
                silent_mode: false,
                auto3d: false,
                op: { outdoor, defrost: false, consumption: 0, current: 0, compr_freq: 0, ou_fan: 0 },
            },
        };
        globalThis.fetch = async () => ({ ok: true, json: async () => payload });
        const device = Object.create(Device.prototype);
        device.brand = 'mhi';
        device.apiClient = new ApiClient('127.0.0.1', 80, '/control', {});
        device.updateStatusBase = async () => {};
        device.publishEnum = async () => {};
        device.reportPollFailure = async (error) => { throw error; };
        const published = [];
        device.setCapabilityValue = async (id, value) => {
            if (id === 'measure_temperature.outside') published.push(value);
        };
        await device.updateStatus();
        return published;
    };

    try {
        const results = [];
        for (const scale of ['F', 'C']) {
            results.push(await probe(scale, 0));
            results.push(await probe(scale, 50));
        }
        assert.deepStrictEqual(results, [[], [50], [], [50]]);
    } finally {
        globalThis.fetch = realFetch;
        Module._load = originalLoad;
    }
});

test('a pipe temperature the unit does not report cannot break the LG poll', () => {
    // '-' is the unit's own fill for a pipe-middle temp it has no reading for; publishing it
    // raw threw every poll and killed every publish that follows it, so only a real number
    // goes to Homey (null renders as a dash instead of a stale value)
    assert.match(src('drivers/lg/device.ts'), /await this\.setCapabilityValue\('measure_temperature\.pipe_mid', typeof status\.heatpump\.op\.tpipemid === 'number' \? status\.heatpump\.op\.tpipemid : null\);/);
});

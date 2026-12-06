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
    assert.match(src('drivers/mitsubishi_electric/device.ts'), /status\.heatpump\.oper \|\| status\.heatpump\.tout != 0/);
    assert.match(src('drivers/mitsubishi_heavy_industries/device.ts'), /status\.heatpump\.oper \|\| status\.heatpump\.op\.outdoor != 0/);
    assert.doesNotMatch(src('drivers/panasonic/device.ts'), /status\.heatpump\.oper \|\|/);
});

test('address-change callback skips results without a txt block', () => {
    assert.match(src('lib/baseDevice.ts'), /if \(!discoveryResult\.txt\) \{/);
});
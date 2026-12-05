// Pins for the Dec-2026 audit fixes (0.13.2 batch). The driver/device classes extend
// Homey.* and cannot run outside the Homey runtime, so these assert the fixed SHAPE of
// the wiring as source text. Every assertion below fails against the pre-fix code.
// Brittle by design: if a fix is deliberately refactored, update the pin in the same commit.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('LG boolean _is listeners return the raw capability value (cards declare no args)', () => {
    const src = read('drivers/lg/driver.ts');
    for (const cap of ['lg_autodry', 'lg_purifier', 'lg_energy_saving', 'lg_hswing', 'lg_vswing']) {
        const m = src.match(new RegExp(
            `getConditionCard\\('${cap}_is'\\)\\.registerRunListener\\(async \\(args, state\\) => \\{\\s*return ([^;]+);`));
        assert.ok(m, `no run listener found for ${cap}_is`);
        assert.strictEqual(m[1].trim(), `args.device.getCapabilityValue('${cap}')`,
            `${cap}_is must return the raw value: the card declares no args, so args.${cap} is undefined and the condition would always be false`);
    }
});

test('Panasonic preset cards have listeners with the declared dropdown arg', () => {
    const src = read('drivers/panasonic/driver.ts');
    for (const kind of ['pana_preset_changed', 'pana_preset_is']) {
        const m = src.match(new RegExp(
            `get(?:Trigger|Condition)Card\\('${kind}'\\)\\.registerRunListener\\(async \\(args, state\\) => \\{\\s*return ([^;]+);`));
        assert.ok(m, `${kind} has no run listener (dead card)`);
        assert.strictEqual(m[1].trim(),
            `args.pana_preset === args.device.getCapabilityValue('pana_preset')`,
            `${kind} must filter on its declared dropdown arg, mirroring baseDriver's enum pattern`);
    }
    assert.match(src, /getActionCard\('pana_preset_set'\)\.registerRunListener\(async \(args, state\) => \{\s*await args\.device\.triggerCapabilityListener\('pana_preset', args\.pana_preset\);/,
        'pana_preset_set must trigger the capability with its dropdown arg');
});

test('battery/humidity lifecycle gate excludes the "-" sentinel like the write gate', () => {
    const src = read('lib/baseDevice.ts');
    // Pin the exact gate that guards the addCapability block: the pre-fix gate was
    // presence-only (`if (status.sensor && status.sensor.thermometer)`), which adds
    // battery/humidity for a '-' sentinel thermometer and never fills them.
    assert.match(src, /if \(status\.sensor && status\.sensor\.thermometer && status\.sensor\.thermometer\.name != '-'\) \{\s*\n\s*if \(!capabilities\.includes\('measure_battery'\)\)/,
        'lifecycle gate must exclude the ESP32 "-" sentinel, matching the value-write gate below it');
});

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
    // review finding: the raw-return pattern is only correct while these cards declare NO args —
    // pin the compose side so adding an arg later forces a listener-pattern update.
    const compose = JSON.parse(read('drivers/lg/driver.flow.compose.json'));
    for (const c of compose.conditions || []) {
        if (/^lg_(autodry|purifier|energy_saving|hswing|vswing)_is$/.test(c.id)) {
            assert.deepStrictEqual(c.args || [], [], `${c.id} must declare no args (raw-return pattern)`);
        }
    }
});

test('Panasonic preset cards have listeners with the declared dropdown arg', () => {
    const src = read('drivers/panasonic/driver.ts');
    for (const [kind, getter] of [['pana_preset_changed', 'Trigger'], ['pana_preset_is', 'Condition']]) {
        const m = src.match(new RegExp(
            `get${getter}Card\\('${kind}'\\)\\.registerRunListener\\(async \\(args, state\\) => \\{\\s*return ([^;]+);`));
        assert.ok(m, `${kind} has no ${getter}Card run listener (dead card)`);
        assert.strictEqual(m[1].trim(),
            `args.pana_preset === args.device.getCapabilityValue('pana_preset')`,
            `${kind} must filter on its declared dropdown arg, mirroring baseDriver's enum pattern`);
    }
    assert.match(src, /getActionCard\('pana_preset_set'\)\.registerRunListener\(async \(args, state\) => \{\s*await args\.device\.triggerCapabilityListener\('pana_preset', args\.pana_preset\);/,
        'pana_preset_set must trigger the capability with its dropdown arg');
    // review finding: source pins alone would still pass if the cards stopped DECLARING the
    // arg they filter on — pin the compose side too.
    const compose = JSON.parse(read('drivers/panasonic/driver.flow.compose.json'));
    let presetCards = 0;
    for (const kind of ['triggers', 'conditions', 'actions']) {
        for (const c of compose[kind] || []) {
            if (!c.id.startsWith('pana_preset')) continue;
            presetCards++;
            assert.ok((c.args || []).some(a => a.name === 'pana_preset'),
                `${c.id} must declare the pana_preset dropdown arg its listener filters on`);
        }
    }
    assert.strictEqual(presetCards, 3, 'expected exactly 3 pana_preset cards in compose');
});

test('all temperature-input definitions expose external_api', () => {
    const drivers = {
        lg: 'lg',
        me: 'mitsubishi_electric',
        mhi: 'mitsubishi_heavy_industries',
        mhi_xy: 'mitsubishi_heavy_industries_xy',
        pana: 'panasonic',
    };
    const expectedInventory = Object.entries(drivers).flatMap(([brand, driver]) => [
        { driver, card: `${brand}_tinp_changed`, arg: `${brand}_tinp`, type: 'dropdown', externalApi: true },
        { driver, card: `${brand}_tinp_is`, arg: `${brand}_tinp`, type: 'dropdown', externalApi: true },
    ]);
    for (const brand of Object.keys(drivers)) {
        const capability = JSON.parse(read(`.homeycompose/capabilities/${brand}_tinp.json`));
        assert.ok(capability.values.some(value => value.id === 'external_api'),
            `${brand}_tinp capability must declare external_api`);
    }

    const actualInventory = [];
    for (const driver of Object.values(drivers)) {
        const compose = JSON.parse(read(`drivers/${driver}/driver.flow.compose.json`));
        for (const kind of ['triggers', 'conditions', 'actions']) {
            for (const card of compose[kind] || []) {
                for (const arg of card.args || []) {
                    if (!arg.name || !arg.name.endsWith('_tinp')) continue;
                    actualInventory.push({
                        driver,
                        card: card.id,
                        arg: arg.name,
                        type: arg.type,
                        externalApi: (arg.values || []).some(value => value.id === 'external_api'),
                    });
                }
            }
        }
    }
    assert.deepStrictEqual(actualInventory, expectedInventory);
});

test('battery/humidity lifecycle gate excludes the "-" sentinel like the write gate', () => {
    const src = read('lib/baseDevice.ts');
    // Pin the exact gate that guards the addCapability block: the pre-fix gate was
    // presence-only (`if (status.sensor && status.sensor.thermometer)`), which adds
    // battery/humidity for a '-' sentinel thermometer and never fills them.
    assert.match(src, /if \(status\.sensor && status\.sensor\.thermometer && status\.sensor\.thermometer\.name != '-'\) \{\s*\n\s*if \(!capabilities\.includes\('measure_battery'\)\)/,
        'lifecycle gate must exclude the ESP32 "-" sentinel, matching the value-write gate below it');
});

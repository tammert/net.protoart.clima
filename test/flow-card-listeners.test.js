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

test('Daikin flow cards pair with listeners and declare the approved values', () => {
    const compose = JSON.parse(read('drivers/daikin/driver.flow.compose.json'));
    const driver = read('drivers/daikin/driver.ts');
    const base = read('lib/baseDriver.ts');
    const enumGroups = {
        tinp: ['internal', 'wireless', 'external', 'external_api'],
        operating_mode: ['auto', 'cool', 'fan', 'dry', 'heat', 'off'],
        fan_speed: ['auto', 'silent', 'slow', 'low', 'med', 'high', 'superhigh'],
        vane_mode: ['off', 'swing'],
        wide_vane_mode: ['off', 'swing'],
        preset: ['normal', 'powerful', 'quiet', 'comfort'],
    };
    const baseGroups = {
        tinp: 'tinpCapabilityName',
        operating_mode: 'operatingModeCapabilityName',
        fan_speed: 'fanSpeedCapabilityName',
        vane_mode: 'vaneModeCapabilityName',
        wide_vane_mode: 'wideVaneModeCapabilityName',
    };
    const expected = [];
    for (const [group, values] of Object.entries(enumGroups)) {
        const capability = `daikin_${group}`;
        const cards = group === 'tinp' ? [
            ['triggers', 'changed', 'Trigger'],
            ['conditions', 'is', 'Condition'],
        ] : [
            ['triggers', 'changed', 'Trigger'],
            ['conditions', 'is', 'Condition'],
            ['actions', 'set', 'Action'],
        ];
        for (const [kind, suffix, getter] of cards) {
            const id = `${capability}_${suffix}`;
            expected.push({ id, kind, capability, values });
            if (baseGroups[group]) {
                const variable = baseGroups[group];
                const call = `get${getter}CardSafe(\`\${${variable}}_${suffix}\`)`;
                assert.ok(base.includes(call), `${id} must use the base ${getter} listener`);
            } else {
                assert.ok(driver.includes(`get${getter}Card('${id}').registerRunListener`),
                    `${id} must have its own ${getter} listener`);
            }
        }
    }
    for (const capability of ['daikin_eco', 'daikin_streamer']) {
        for (const [kind, suffix, getter] of [
            ['triggers', 'true', 'Trigger'],
            ['triggers', 'false', 'Trigger'],
            ['conditions', 'is', 'Condition'],
            ['actions', 'set', 'Action'],
        ]) {
            const id = `${capability}_${suffix}`;
            expected.push({ id, kind, capability, boolean: true });
            assert.ok(driver.includes(`get${getter}Card('${id}').registerRunListener`),
                `${id} must have its own ${getter} listener`);
        }
    }
    expected.push(
        { id: 'daikin_remote_temperature_set', kind: 'actions' },
        { id: 'daikin_restart', kind: 'actions' },
    );
    assert.ok(base.includes('getActionCardSafe(`${this.brand}_remote_temperature_set`)'));
    assert.ok(base.includes('getActionCardSafe(`${this.brand}_restart`)'));

    const actual = [];
    for (const kind of ['triggers', 'conditions', 'actions']) {
        for (const card of compose[kind] || []) actual.push({ ...card, kind });
    }
    assert.deepStrictEqual(actual.map(card => card.id).sort(), expected.map(card => card.id).sort());
    const tinpCapability = JSON.parse(read('.homeycompose/capabilities/daikin_tinp.json'));
    assert.deepStrictEqual(tinpCapability.values.map(value => value.id), enumGroups.tinp);
    assert.strictEqual(tinpCapability.uiComponent, 'sensor');
    assert.strictEqual(tinpCapability.setable, false);
    assert.ok(!actual.some(card => card.id === 'daikin_tinp_set'));
    assert.ok(!driver.includes("getActionCard('daikin_tinp_set')"));
    for (const wanted of expected) {
        const card = actual.find(candidate => candidate.id === wanted.id);
        assert.ok(card, `missing ${wanted.id}`);
        assert.strictEqual(card.kind, wanted.kind, `${wanted.id} must be a ${wanted.kind} card`);
        if (wanted.values) {
            const arg = (card.args || []).find(arg => arg.name === wanted.capability);
            assert.ok(arg, `${wanted.id} must declare ${wanted.capability}`);
            assert.strictEqual(arg.type, 'dropdown');
            assert.deepStrictEqual(arg.values.map(value => value.id), wanted.values);
        }
        if (wanted.boolean && wanted.id.endsWith('_set')) {
            assert.ok((card.args || []).some(arg => arg.name === 'boolean' && arg.type === 'checkbox'));
        }
    }
    const directListenerIds = [...driver.matchAll(/get(?:Trigger|Condition|Action)Card\('(daikin_[^']+)'/g)].map(match => match[1]);
    for (const id of directListenerIds) {
        assert.ok(expected.some(card => card.id === id), `listener ${id} has no compose card`);
    }
});

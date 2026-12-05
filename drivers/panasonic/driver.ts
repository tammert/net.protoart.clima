import ClimateControlDriver from '../../lib/baseDriver';

module.exports = class PanasonicDriver extends ClimateControlDriver {
    async onInit() {
        this.brand = "pana"
        await super.onInit();

        // Panasonic-specific boolean mode ("Then..."/"And..."/"When...") flow card listeners
        for (const mode of ['pana_milddry', 'pana_nanoex', 'pana_eco', 'pana_econavi']) {
            this.homey.flow.getTriggerCard(`${mode}_true`).registerRunListener(async (args, state) => {
                return args.device.getCapabilityValue(mode);
            });
            this.homey.flow.getTriggerCard(`${mode}_false`).registerRunListener(async (args, state) => {
                return !args.device.getCapabilityValue(mode);
            });
            this.homey.flow.getConditionCard(`${mode}_is`).registerRunListener(async (args, state) => {
                return args.device.getCapabilityValue(mode);
            });
            this.homey.flow.getActionCard(`${mode}_set`).registerRunListener(async (args, state) => {
                await args.device.triggerCapabilityListener(mode, args.boolean);
            });
        }

        // Panasonic preset cards (dropdown arg 'pana_preset') — mirror baseDriver's enum wiring;
        // without these the trio shipped dead (conditions/actions never evaluate, trigger filter missing).
        this.homey.flow.getTriggerCard('pana_preset_changed').registerRunListener(async (args, state) => {
            return args.pana_preset === args.device.getCapabilityValue('pana_preset');
        });
        this.homey.flow.getConditionCard('pana_preset_is').registerRunListener(async (args, state) => {
            return args.pana_preset === args.device.getCapabilityValue('pana_preset');
        });
        this.homey.flow.getActionCard('pana_preset_set').registerRunListener(async (args, state) => {
            await args.device.triggerCapabilityListener('pana_preset', args.pana_preset);
        });

        this.log('PanasonicDriver has been initialized');
    }
}

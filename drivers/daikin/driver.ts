import ClimateControlDriver from '../../lib/baseDriver';

module.exports = class DaikinDriver extends ClimateControlDriver {
    async onInit() {
        this.brand = "daikin"
        await super.onInit();

        this.homey.flow.getTriggerCard('daikin_eco_true').registerRunListener(async (args, state) => {
            return args.device.getCapabilityValue('daikin_eco');
        });
        this.homey.flow.getTriggerCard('daikin_eco_false').registerRunListener(async (args, state) => {
            return !args.device.getCapabilityValue('daikin_eco');
        });
        this.homey.flow.getConditionCard('daikin_eco_is').registerRunListener(async (args, state) => {
            return args.device.getCapabilityValue('daikin_eco');
        });
        this.homey.flow.getActionCard('daikin_eco_set').registerRunListener(async (args, state) => {
            await args.device.triggerCapabilityListener('daikin_eco', args.boolean);
        });

        this.homey.flow.getTriggerCard('daikin_streamer_true').registerRunListener(async (args, state) => {
            return args.device.getCapabilityValue('daikin_streamer');
        });
        this.homey.flow.getTriggerCard('daikin_streamer_false').registerRunListener(async (args, state) => {
            return !args.device.getCapabilityValue('daikin_streamer');
        });
        this.homey.flow.getConditionCard('daikin_streamer_is').registerRunListener(async (args, state) => {
            return args.device.getCapabilityValue('daikin_streamer');
        });
        this.homey.flow.getActionCard('daikin_streamer_set').registerRunListener(async (args, state) => {
            await args.device.triggerCapabilityListener('daikin_streamer', args.boolean);
        });

        this.homey.flow.getTriggerCard('daikin_preset_changed').registerRunListener(async (args, state) => {
            return args.daikin_preset === args.device.getCapabilityValue('daikin_preset');
        });
        this.homey.flow.getConditionCard('daikin_preset_is').registerRunListener(async (args, state) => {
            return args.daikin_preset === args.device.getCapabilityValue('daikin_preset');
        });
        this.homey.flow.getActionCard('daikin_preset_set').registerRunListener(async (args, state) => {
            await args.device.triggerCapabilityListener('daikin_preset', args.daikin_preset);
        });
        this.homey.flow.getActionCard('daikin_tinp_set').registerRunListener(async (args, state) => {
            await args.device.triggerCapabilityListener('daikin_tinp', args.daikin_tinp);
        });

        this.log('DaikinDriver has been initialized');
    }
}

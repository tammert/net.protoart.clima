import ClimateControlDevice from '../../lib/baseDevice';
import {DaikinStatus} from "../../lib/apiClient";
import {toBoolean} from "../../lib/utils";

module.exports = class DaikinDevice extends ClimateControlDevice {
    async onInit() {
        this.apiEndpoints = {
            power: 'power',
            set_temperature: 'set_temperature',
            operating_mode: 'mode',
            fan_speed: 'fan',
            vane_mode: 'vane',
            wide_vane_mode: 'widevane',
            remote_temperature: 'remote_temperature',
            eco: 'eco',
            streamer: 'streamer',
            preset: 'preset',
            tinp: 'tinp',
        };

        this.brand = "daikin"
        await super.onInit();
        await super.migrateCapabilities([
            'daikin_operating_mode',
            'daikin_fan_speed',
            'daikin_vane_mode',
            'daikin_wide_vane_mode',
            'daikin_eco',
            'daikin_streamer',
            'daikin_preset',
            'daikin_tinp',
            'daikin_compressor_frequency',
            'measure_temperature.outside',
            'measure_temperature.return_air',
            'measure_temperature.pipe_mid',
            'measure_temperature.control',
            'measure_power',
        ], [])

        this.registerApiCapabilityListener(`${this.brand}_eco`, 'setEco', 'eco');
        this.registerApiCapabilityListener(`${this.brand}_streamer`, 'setStreamer', 'streamer');
        this.registerApiCapabilityListener(`${this.brand}_preset`, 'setPreset', 'preset');
        this.registerApiCapabilityListener(`${this.brand}_tinp`, 'setTinp', 'temperature input');

        await this.startPolling(this.getSetting("polling_interval") || 1 as number)

        this.log('DaikinDevice has been initialized');
    }

    async updateStatus() {
        try {
            const status: DaikinStatus = await this.apiClient.getStatus();
            if (status.heatpump.mode === 'fan_only') {
                status.heatpump.mode = 'fan';
            }
            await this.updateStatusBase(status);

            await this.publishEnum(`${this.brand}_vane_mode`, status.heatpump.vane);
            await this.publishEnum(`${this.brand}_wide_vane_mode`, status.heatpump.widevane);
            await this.setCapabilityValue(`${this.brand}_eco`, toBoolean(status.heatpump.eco));
            await this.setCapabilityValue(`${this.brand}_streamer`, toBoolean(status.heatpump.streamer));
            await this.publishEnum(`${this.brand}_preset`, status.heatpump.preset);
            await this.setCapabilityValue('measure_temperature.return_air', typeof status.heatpump.op.return_air === 'number' ? status.heatpump.op.return_air : null);
            await this.setCapabilityValue('measure_temperature.outside', typeof status.heatpump.op.tout === 'number' ? status.heatpump.op.tout : null);
            await this.setCapabilityValue('measure_temperature.pipe_mid', typeof status.heatpump.op.tpipe === 'number' ? status.heatpump.op.tpipe : null);
            await this.setCapabilityValue(`${this.brand}_compressor_frequency`, typeof status.heatpump.op.compr_freq === 'number' ? status.heatpump.op.compr_freq : null);
            await this.setCapabilityValue('measure_power', typeof status.heatpump.op.pinp === 'number' ? status.heatpump.op.pinp : null);
        } catch (error) {
            await this.reportPollFailure(error);
        }
    }

    async onAdded() {
        this.log('DaikinDevice has been added');
    }

    async onRenamed(name: string) {
        this.log('DaikinDevice was renamed');
    }
};

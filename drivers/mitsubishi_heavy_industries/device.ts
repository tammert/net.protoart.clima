import ClimateControlDevice from '../../lib/baseDevice';
import {MitsubishiHeavyIndustriesStatus} from "../../lib/apiClient";
import {toBoolean} from "../../lib/utils";

module.exports = class MitsubishiHeavyIndustriesDevice extends ClimateControlDevice {
    async onInit() {
        this.apiEndpoints = {
            power: 'power',
            set_temperature: 'set_temperature',
            operating_mode: 'mode',
            fan_speed: 'fan',
            vane_mode: 'vane',
            wide_vane_mode: 'vanelr',
            remote_temperature: 'remote_temperature',
            silent_mode: 'silent_mode',
            auto3d: 'auto3d',
        };

        this.brand = "mhi"
        await super.onInit();
        await super.migrateCapabilities(
            ['mhi_silent_mode', 'mhi_auto3d', 'mhi_tinp', 'measure_temperature.control'],
            ['mhi_tinp_external']
        )

        // MHI specific listeners
        this.registerApiCapabilityListener(`${this.brand}_silent_mode`, 'setSilentMode', 'silent mode');
        this.registerApiCapabilityListener(`${this.brand}_auto3d`, 'setAuto3d', '3D auto');

        // Start polling
        await this.startPolling(this.getSetting("polling_interval") || 1 as number)

        this.log('MitsubishiHeavyIndustriesDevice has been initialized');
    }

    async updateStatus() {
        try {
            const status: MitsubishiHeavyIndustriesStatus = await this.apiClient.getStatus();
            await this.updateStatusBase(status);

            // brand-specific capabilities
            await this.publishEnum(`${this.brand}_vane_mode`, status.heatpump.vane);
            await this.publishEnum(`${this.brand}_wide_vane_mode`, status.heatpump.vanelr);
            await this.setCapabilityValue(`${this.brand}_defrost_active`, toBoolean(status.heatpump.op.defrost));
            await this.setCapabilityValue(`${this.brand}_silent_mode`, toBoolean(status.heatpump.silent_mode));
            await this.setCapabilityValue(`${this.brand}_auto3d`, toBoolean(status.heatpump.auto3d));
            await this.setCapabilityValue('meter_power', status.heatpump.op.consumption);
            await this.setCapabilityValue('measure_power', status.heatpump.op.current * 230); // current in Amps, approximate W by using 230V
            // A module reporting 0 means no outside reading; compare in Celsius so Fahrenheit cannot bypass this check.
            if (status.heatpump.oper || status.heatpump.op.outdoor != this.apiClient.toCelsius(0)) {
                // outside temperature is only reported when the unit is on
                await this.setCapabilityValue('measure_temperature.outside', status.heatpump.op.outdoor);
            }
            await this.setCapabilityValue(`${this.brand}_compressor_frequency`, status.heatpump.op.compr_freq);
            await this.setCapabilityValue(`${this.brand}_outdoor_fan_speed`, status.heatpump.op.ou_fan);
        } catch (error) {
            await this.reportPollFailure(error);
        }
    }

    async onAdded() {
        this.log('MitsubishiHeavyIndustriesDevice has been added');
    }

    async onRenamed(name: string) {
        this.log('MitsubishiHeavyIndustriesDevice was renamed');
    }
};

import ClimateControlDevice from '../../lib/baseDevice';
import {MitsubishiElectricStatus} from "../../lib/apiClient";
import {toBoolean} from "../../lib/utils";

module.exports = class MitsubishiElectricDevice extends ClimateControlDevice {
    async onInit() {
        this.apiEndpoints = {
            power: 'power',
            set_temperature: 'set_temperature',
            operating_mode: 'mode',
            fan_speed: 'fan',
            vane_mode: 'vane',
            wide_vane_mode: 'widevane',
            remote_temperature: 'remote_temperature',
        };

        this.brand = "me"
        await super.onInit();
        await super.migrateCapabilities(['me_tinp', 'measure_temperature.control'], ['me_tinp_external'])

        // Start polling
        await this.startPolling(this.getSetting("polling_interval") || 1 as number)

        this.log('MitsubishiElectricDevice has been initialized');
    }

    async updateStatus() {
        try {
            const status: MitsubishiElectricStatus = await this.apiClient.getStatus();
            await this.updateStatusBase(status);

            // brand-specific capabilities
            await this.publishEnum(`${this.brand}_vane_mode`, status.heatpump.vane);
            await this.publishEnum(`${this.brand}_wide_vane_mode`, status.heatpump.widevane);
            await this.setCapabilityValue(`${this.brand}_defrost_active`, toBoolean(status.heatpump.defrost));
            await this.setCapabilityValue('meter_power', status.heatpump.tpcns);
            await this.setCapabilityValue('measure_power', status.heatpump.pinp);
            // A module reporting 0 means no outside reading; compare in Celsius so Fahrenheit cannot bypass this check.
            if (status.heatpump.oper || status.heatpump.tout != this.apiClient.convertTemperature(0, this.apiClient.moduleTemperatureScale, 'C')) {
                // outside temperature is only reported when the unit is on
                await this.setCapabilityValue('measure_temperature.outside', status.heatpump.tout);
            }
        } catch (error) {
            await this.reportPollFailure(error);
        }
    }

    async onAdded() {
        this.log('MitsubishiElectricDevice has been added');
    }

    async onRenamed(name: string) {
        this.log('MitsubishiElectricDevice was renamed');
    }
};

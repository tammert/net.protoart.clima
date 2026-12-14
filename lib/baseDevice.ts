import Homey from 'homey';
import ApiClient, {ApiEndpoints} from "./apiClient";
import {toTinpEnumValue, toBoolean} from "./utils";

abstract class ClimateControlDevice extends Homey.Device {
    protected apiClient!: ApiClient
    protected apiEndpoints!: ApiEndpoints
    protected brand!: string
    protected pollingInterval!: NodeJS.Timeout;
    private pollFailures = 0;

    async onInit() {
        // generate brand-specific names for the capabilities
        const operatingModeCapabilityName = `${this.brand}_operating_mode`
        const fanSpeedCapabilityName = `${this.brand}_fan_speed`
        const vaneModeCapabilityName = `${this.brand}_vane_mode`
        const wideVaneModeCapabilityName = `${this.brand}_wide_vane_mode`

        // Get the device's IP address from store
        const address = this.getStoreValue('address');
        const port = this.getStoreValue('port');
        const path = this.getStoreValue('path');

        this.log('device name: ', this.getName());
        this.log('device serial: ', this.getData().id);
        this.log('device address:', `${address}:${port}${path}`);

        // Initialize API client
        this.apiClient = new ApiClient(address, port, path, this.apiEndpoints, this.getSetting('password'));

        // onoff
        this.registerCapabilityListener('onoff', async (value: boolean) => {
            this.log('onoff capability changed to:', value);

            try {
                await this.apiClient.setPower(value);
                await this.setCapabilityValue('onoff', value);
                this.log('power set successfully to:', value);
            } catch (error) {
                this.error('failed to set power:', error);
                throw new Error(`failed to turn ${value ? 'on' : 'off'}: ${error}`);
            }
        });

        // operating_mode
        this.registerCapabilityListener(operatingModeCapabilityName, async (value: string) => {
            this.log('operating_mode capability changed to:', value);

            try {
                await this.apiClient.setOperatingMode(value);
                await this.setCapabilityValue(operatingModeCapabilityName, value);
                this.log('operating mode set successfully to:', value);
            } catch (error) {
                this.error('failed to set operating mode:', error);
                throw new Error(`failed to set operating mode to ${value}: ${error}`);
            }
        });

        // fan_speed
        this.registerCapabilityListener(fanSpeedCapabilityName, async (value: string) => {
            this.log('fan_speed capability changed to:', value);

            try {
                await this.apiClient.setFanSpeed(value);
                await this.setCapabilityValue(fanSpeedCapabilityName, value);
                this.log('fan speed set successfully to:', value);
            } catch (error) {
                this.error('failed to set fan speed:', error);
                throw new Error(`failed to set fan speed to ${value}: ${error}`);
            }
        });

        // vane_mode
        this.registerCapabilityListener(vaneModeCapabilityName, async (value: string) => {
            this.log('vane_mode capability changed to:', value);

            try {
                await this.apiClient.setVaneMode(value);
                await this.setCapabilityValue(vaneModeCapabilityName, value);
                this.log('vane mode set successfully to:', value);
            } catch (error) {
                this.error('failed to set vane mode:', error);
                throw new Error(`failed to set vane mode to ${value}: ${error}`);
            }
        });

        // wide_vane_mode only for brands that expose the endpoint (not LG, which has hswing/vswing instead, and not MHI_XY)
        if (this.apiEndpoints["wide_vane_mode"]) {
            this.registerCapabilityListener(wideVaneModeCapabilityName, async (value: string) => {
                this.log('wide_vane_mode capability changed to:', value);

                try {
                    await this.apiClient.setWideVaneMode(value);
                    await this.setCapabilityValue(wideVaneModeCapabilityName, value);
                    this.log('horizontal vane set successfully to:', value);
                } catch (error) {
                    this.error('failed to set horizontal vane:', error);
                    throw new Error(`failed to set horizontal vane to ${value}: ${error}`);
                }
            });
        }

        // target_temperature
        this.registerCapabilityListener('target_temperature', async (value: number) => {
            this.log('target_temperature capability changed to:', value);

            try {
                await this.apiClient.setTemperature(value);
                await this.setCapabilityValue('target_temperature', value);
                this.log('temperature set successfully to:', value);
            } catch (error) {
                this.error('failed to set temperature:', error);
                throw new Error(`failed to set temperature to ${value}: ${error}`);
            }
        });
    }

    async onSettings({oldSettings, newSettings, changedKeys}: {
        oldSettings: { [p: string]: boolean | string | number | undefined | null };
        newSettings: { [p: string]: boolean | string | number | undefined | null };
        changedKeys: string[]
    }): Promise<string | void> {
        if (Homey.env.NODE_ENV === 'development') {
            this.log('onSettings:\n', oldSettings, newSettings, changedKeys);
        }

        if (changedKeys.includes("polling_interval")) {
            await this.startPolling(<number>newSettings["polling_interval"]);
        }
        if (changedKeys.includes("temperature_step_size")) {
            const opts = this.getCapabilityOptions("target_temperature")
            opts.step = newSettings["temperature_step_size"];
            await this.setCapabilityOptions("target_temperature", opts);
        }
        if (changedKeys.includes("password")) {
            this.apiClient = new ApiClient(this.getStoreValue('address'), this.getStoreValue('port'), this.getStoreValue('path'), this.apiEndpoints, String(newSettings["password"] ?? ''));
            try {
                await this.apiClient.getStatus();
            } catch (error) {
                // throw = shown to the user AND leaves the setting unsaved (docs); a returned
                // string is silently ignored on Homey 13.6 (owner live test 2026-12-12)
                this.apiClient = new ApiClient(this.getStoreValue('address'), this.getStoreValue('port'), this.getStoreValue('path'), this.apiEndpoints, String(oldSettings["password"] ?? ''));
                throw new Error(`failed to connect with that password: ${error instanceof Error ? error.message : error}`);
            }
        }
    }

    async startPolling(pollingInterval: number) {
        if (this.pollingInterval) {
            this.homey.clearInterval(this.pollingInterval);
        }

        await this.updateStatus();
        this.pollingInterval = this.homey.setInterval(async () => {
            await this.updateStatus();
        }, pollingInterval * 60000);
    }

    abstract updateStatus(status?: any): Promise<void>;

    protected registerApiCapabilityListener(capabilityId: string, apiMethodName: keyof ApiClient, label: string) {
        this.registerCapabilityListener(capabilityId, async (value: any) => {
            this.log(`${label} capability changed to:`, value);
            try {
                const method = this.apiClient[apiMethodName] as Function;
                await method.call(this.apiClient, value);
                await this.setCapabilityValue(capabilityId, value);
                this.log(`${label} set successfully to:`, value);
            } catch (error) {
                this.error(`failed to set ${label}:`, error);
                throw new Error(`failed to set ${label} to ${value}: ${error instanceof Error ? error.message : error}`);
            }
        });
    }

    // An enum capability throws on a value outside its declared set; that throw would land
    // in the poll catch and mark the device unavailable. Log and skip instead: the tile keeps
    // its last known value and the raw value lands in the log.
    protected async publishEnum(capabilityId: string, value: any) {
        try {
            await this.setCapabilityValue(capabilityId, value);
        } catch (error) {
            this.log(`unknown value for ${capabilityId}, skipped: ${JSON.stringify(value)}`);
        }
    }

    // A single timeout must not mark the whole device unavailable: the module often stalls
    // several seconds on wake from idle (diagnostics report bfbf88de, Dec 2026). Gate on 3
    // consecutive failed status updates; every failure still lands in the error log.
    protected async reportPollFailure(error: unknown) {
        this.pollFailures += 1;
        this.error(`failed to update status (${this.pollFailures} consecutive):`, error);
        if (this.pollFailures >= 3) {
            await this.setUnavailable(error instanceof Error ? error.message : 'unknown error');
        }
    }

    async updateStatusBase(status: any) {
        if (Homey.env.NODE_ENV === 'development') {
            this.log('status received:\n', status);
        }

        try {
            // check if a wireless temperature sensor is connected - set capabilities accordingly
            const capabilities = this.getCapabilities()
            // sentinel gate must match the value-write gate below: a '-' thermometer name means no
            // usable sensor, so adding battery/humidity here would create cards that never fill
            if (status.sensor && status.sensor.thermometer && status.sensor.thermometer.name != '-') {
                if (!capabilities.includes('measure_battery')) {
                    this.log('adding capability for measure_battery');
                    await this.addCapability('measure_battery');
                }
                if (!capabilities.includes('measure_humidity')) {
                    this.log('adding capability for measure_humidity');
                    await this.addCapability('measure_humidity');
                }
            } else {
                if (capabilities.includes('measure_battery')) {
                    this.log('removing capability for measure_battery');
                    await this.removeCapability('measure_battery')
                }
                if (capabilities.includes('measure_humidity')) {
                    this.log('removing capability for measure_humidity');
                    await this.removeCapability('measure_humidity')
                }
            }

            // generic capabilities
            await this.setCapabilityValue('onoff', toBoolean(status.heatpump.power));
            await this.publishEnum(`${this.brand}_operating_mode`, status.heatpump.mode);
            await this.publishEnum(`${this.brand}_fan_speed`, status.heatpump.fan);
            await this.setCapabilityValue('target_temperature', status.heatpump.set_temperature);
            await this.setCapabilityValue('measure_temperature', this.apiClient.getTemperatureFromStatus(status));
            await this.setCapabilityValue('measure_temperature.control', status.heatpump.actual_temperature);
            const tinpValue = toTinpEnumValue(status.heatpump.tinp);
            if (tinpValue === null) {
                this.log(`unknown tinp value from device: ${JSON.stringify(status.heatpump.tinp)}`);
            }
            await this.setCapabilityValue(`${this.brand}_tinp`, tinpValue);

            if (status.sensor && status.sensor.thermometer && status.sensor.thermometer.name != '-') {
                await this.setCapabilityValue('measure_humidity', status.sensor.thermometer.hact);
                await this.setCapabilityValue('measure_battery', status.sensor.thermometer.batt);
            }

            this.pollFailures = 0;
            await this.setAvailable();
        } catch (error) {
            await this.reportPollFailure(error);
        }
    }

    // Homey reports the module's live IP on three discovery events; only AddressChanged
    // fires for a mid-session IP change, while an app restart or wifi drop re-finds the
    // box via Available/LastSeenChanged. Listening to AddressChanged alone strands the
    // device at a stale IP until delete + re-add (tweakers report, Dec 2026), so all
    // three converge on the rebind handler below.
    async onDiscoveryAvailable(discoveryResult: any) {
        await this.rebindIfMoved(discoveryResult, 'available');
    }

    async onDiscoveryAddressChanged(discoveryResult: any) {
        await this.rebindIfMoved(discoveryResult, 'address-changed');
    }

    async onDiscoveryLastSeenChanged(discoveryResult: any) {
        await this.rebindIfMoved(discoveryResult, 'last-seen-changed');
    }

    // A result without a txt block still rebinds: port and path fall back to the store.
    // The v0.13.3 guard that ignored txt-less results discarded valid address changes.
    private async rebindIfMoved(discoveryResult: any, trigger: string) {
        if (Homey.env.NODE_ENV === 'development') {
            this.log(`discovery (${trigger}):\n`, discoveryResult);
        }
        const oldAddress = this.getStoreValue('address');
        const address: string | undefined = discoveryResult && discoveryResult.address;
        if (!address || address === oldAddress) {
            return;
        }
        try {
            await this.setStoreValue('address', address);
            const port = discoveryResult.port || this.getStoreValue('port');
            const path = discoveryResult.txt ? discoveryResult.txt.path : this.getStoreValue('path');
            this.apiClient = new ApiClient(address, port, path, this.apiEndpoints, this.getSetting('password'));
            this.log(`rebound ${this.getName()} via discovery (${trigger}): ${oldAddress} -> ${address}`);
        } catch (error) {
            // a discovery hook must never throw into Homey's event delivery
            this.error(`failed to rebind ${this.getName()} to ${address}:`, error);
        }
    }

    async onDeleted() {
        if (this.pollingInterval) {
            this.homey.clearInterval(this.pollingInterval);
        }

        this.log('ClimateControlDevice has been deleted');
    }

    async migrateCapabilities(added: string[], removed: string[]) {
        const capabilities = this.getCapabilities();

        for (const capability of removed) {
            if (capabilities.includes(capability)) {
                this.log(`removing capability ${capability}`);
                try {
                    await this.removeCapability(capability);
                } catch (err) {
                    this.error(`failed to remove capability ${capability}:`, err);
                }
            }
        }

        for (const capability of added) {
            if (!capabilities.includes(capability)) {
                this.log(`adding capability ${capability}`);
                try {
                    await this.addCapability(capability);
                } catch (err) {
                    this.error(`failed to add capability ${capability}:`, err);
                }
            }
        }
    }
}

export default ClimateControlDevice;
